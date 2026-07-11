import os
from datetime import datetime

import requests
import streamlit as st


API_URL = os.getenv(
    "RAG_API_URL", "http://localhost:8000"
).rstrip("/")

SCENARIOS = {
    "pack": {
        "number": "01",
        "label": "PACK 1 fault",
        "title": "PACK 1 fault after engine start",
        "aircraft": "A321neo",
        "station": "SGN",
        "ata": "21",
        "time": "Departure in 45 min",
        "confidence": "92%",
        "alert": "Revision conflict detected",
        "summary": "A simulated PACK 1 indication has been reported after engine start. A current-source cross-check is required before engineer sign-off.",
    },
    "hydraulic": {
        "number": "02",
        "label": "GREEN hyd low quantity",
        "title": "GREEN hydraulic low quantity",
        "aircraft": "A320",
        "station": "SGN",
        "ata": "29",
        "time": "Pre-flight walkaround",
        "confidence": "88%",
        "alert": "Leak context requires review",
        "summary": "Fluid staining aft of the right main landing-gear bay requires a simulated leak-isolation evidence package and engineer review.",
    },
    "irs": {
        "number": "03",
        "label": "IRS 2 drift",
        "title": "IRS 2 drift on alignment",
        "aircraft": "A321neo",
        "station": "HAN",
        "ata": "34",
        "time": "Turnaround alignment",
        "confidence": "85%",
        "alert": "Effectivity check required",
        "summary": "An intermittent IRS 2 position mismatch has been reported during alignment. Validate effectivity and related navigation cautions.",
    },
    "panel": {
        "number": "04",
        "label": "Missing panel",
        "title": "Missing panel, lower fuselage",
        "aircraft": "A320",
        "station": "DAD",
        "ata": "53",
        "time": "Inbound turnaround",
        "confidence": "94%",
        "alert": "CDL applicability check",
        "summary": "Panel 196AB is reported missing after inbound arrival. Confirm simulated configuration and CDL applicability.",
    },
}


def inject_css() -> None:
    st.markdown(
        """
        <style>
        :root { --navy:#051521; --panel:#0a2030; --panel2:#0d293b; --line:#234255; --red:#ef3340; --yellow:#f8c630; --cyan:#14d9ea; --muted:#95aabd; }
        .stApp { background: radial-gradient(circle at 72% 2%, #12364b 0, #061925 34%, #04111b 100%); color:#f5f8fb; }
        [data-testid="stHeader"], #MainMenu, footer { display:none; }
        .block-container { max-width: 1680px; padding: 0.7rem 1.15rem 1.5rem; }
        .topbar { display:flex; align-items:center; justify-content:space-between; padding: 0.25rem 0 0.9rem; border-bottom:1px solid #1e3c4d; margin-bottom:0.7rem; }
        .brand { display:flex; gap:12px; align-items:center; } .brandmark { color:var(--red); font-size:37px; font-weight:900; line-height:0.8; transform:skew(-10deg); }
        .brandname { font-weight:750; font-size:27px; letter-spacing:-0.7px; } .brandfor { color:var(--red); font-size:16px; font-weight:700; }
        .demo-badge { border:1px solid var(--yellow); color:var(--yellow); padding:10px 16px; border-radius:7px; font-weight:700; letter-spacing:0.4px; }
        .topmeta { color:#d6e1e9; font-size:14px; display:flex; gap:25px; align-items:center; } .topmeta b { color:white; }
        .side { background:linear-gradient(180deg,#0a2437,#071a29); border:1px solid #204054; border-radius:11px; min-height:720px; padding:15px 0; }
        .side .item { padding:13px 18px; color:#b8c8d4; border-left:3px solid transparent; font-size:15px; } .side .item.active { color:white; background:linear-gradient(90deg,rgba(239,51,64,.34),rgba(239,51,64,.06)); border-left-color:var(--red); font-weight:700; }
        .side .state { margin:158px 18px 0; border-top:1px solid #244253; padding-top:16px; color:#9db3c2; font-size:12px; } .side .state strong { color:#42cf79; }
        .scenario-label { color:#89a4b5; font-size:12px; font-weight:700; letter-spacing:1.1px; min-height:18px; margin:2px 0 5px; } .scenario-label.selected { color:#ff5b63; }
        div.stButton > button { width:100%; min-height:88px; text-align:left; white-space:pre-line; background:#0b2233; color:#d7e3eb; border:1px solid #2a4557; border-radius:8px; font-weight:700; font-size:17px; padding:12px 16px; transition:.15s; }
        div.stButton > button:hover { border-color:#ef3340; color:white; background:#102c40; }
        .main-card, .trace-card, .assurance-card, .evidence-card { background:linear-gradient(145deg,rgba(14,42,60,.98),rgba(7,27,40,.98)); border:1px solid #26475a; border-radius:10px; }
        .main-card { padding:25px; min-height:385px; position:relative; overflow:hidden; } .main-card:before { content:'✈'; position:absolute; left:2%; top:12%; font-size:260px; color:rgba(73,134,158,.08); transform:rotate(-90deg); }
        .hero-title { font-size:38px; font-weight:760; letter-spacing:-1.1px; margin:0 0 12px 150px; position:relative; } .tags { margin-left:150px; position:relative; }
        .tag { display:inline-block; border:1px solid #385267; background:#102d40; padding:7px 12px; border-radius:6px; margin:0 7px 10px 0; color:#d8e6ee; font-size:14px; } .tag.warn { color:#ffd24b; border-color:#9b7321; }
        .alert { margin:8px 0 18px 150px; position:relative; background:linear-gradient(90deg,#9e1f2a,#531b27); border:1px solid var(--red); color:white; border-radius:6px; padding:13px 16px; font-weight:700; } .confidence { float:right; border:1px solid #e28c8c; border-radius:5px; padding:2px 8px; }
        .assessment { margin-left:150px; position:relative; background:rgba(6,22,33,.58); border:1px solid #24475c; border-radius:7px; overflow:hidden; } .assessment-row { display:grid; grid-template-columns: 38% 62%; padding:12px 16px; border-bottom:1px solid #224154; } .assessment-row:last-child { border-bottom:0; } .assessment-row span { color:#b3c5d1; } .assessment-row b { color:#eef5f8; } .assessment-row b.warn { color:#ffd44b; } .assessment-row b.red { color:#ff636b; }
        .evidence-title { display:flex; justify-content:space-between; align-items:center; color:#f2f7fa; font-weight:720; font-size:19px; margin-bottom:8px; } .count { background:#213b4e; padding:4px 9px; border-radius:6px; font-size:13px; }
        .citation { background:#0b2233; border:1px solid #2b4c60; border-left:4px solid var(--cyan); border-radius:8px; padding:13px; margin-bottom:10px; } .citation .id { color:var(--cyan); font-size:17px; font-weight:760; } .citation .meta { color:#a9bfcd; font-size:12px; margin:4px 0 8px; } .citation .pill { display:inline-block; font-size:11px; border:1px solid #3d5969; padding:3px 6px; border-radius:4px; color:#c4d4de; margin-right:4px; }
        .trace-card { padding:18px; min-height:180px; } .trace-title { font-size:18px; font-weight:720; margin-bottom:20px; } .trace { display:flex; justify-content:space-between; gap:8px; } .trace-step { flex:1; position:relative; color:#c7d8e3; font-size:12px; } .trace-step .dot { height:31px; width:31px; border:1px solid #6f8fa1; border-radius:99px; display:flex; align-items:center; justify-content:center; margin-bottom:9px; color:#fff; font-size:14px; } .trace-step:after { content:''; height:1px; background:#476678; position:absolute; top:15px; left:31px; right:0; } .trace-step:last-child:after { display:none; } .trace-step small { color:#4dde83; display:block; margin-top:5px; }
        .assurance-card { padding:26px; text-align:center; min-height:180px; display:flex; flex-direction:column; justify-content:center; } .shield { font-size:35px; color:#e5f0f5; } .assurance-card h3 { margin:8px 0 5px; font-size:21px; } .assurance-card p { color:#b6c8d4; margin:0 0 14px; font-size:14px; } .open-button { border:1px solid #d7e5ed; color:white; padding:8px; border-radius:6px; font-weight:650; }
        .footer-notice { border-top:1px solid #28495b; margin-top:18px; padding:12px 2px 0; color:#e7f0f6; font-size:14px; } .footer-notice b { color:#ff5b63; }
        .stTextArea textarea { background:#081d2c !important; border:1px solid #315469 !important; color:#edf6fa !important; border-radius:7px !important; }
        @media (max-width: 900px) { .side { display:none; } .hero-title,.tags,.alert,.assessment { margin-left:0; } .hero-title { font-size:28px; } .main-card:before { display:none; } .topmeta { display:none; } }
        </style>
        """,
        unsafe_allow_html=True,
    )


@st.cache_data(ttl=60, show_spinner=False)
def request_assessment(question: str, aircraft: str, ata: str) -> dict:
    payload = {
        "question": question,
        "aircraft_family": aircraft,
        "ata_chapter": ata,
        "include_synthetic": True,
        "include_public": True,
        "include_approved": False,
    }
    response = requests.post(f"{API_URL}/v1/assess", json=payload, timeout=20)
    response.raise_for_status()
    return response.json()


def render_header() -> None:
    now = datetime.now().strftime("%H:%M")
    st.markdown(
        f"""
        <div class="topbar"><div class="brand"><div class="brandmark">A</div><div><div class="brandname">Aileron Copilot</div><div class="brandfor">for Vietjet</div></div><div class="demo-badge">▣ &nbsp; DEMO MODE · A321neo</div></div>
        <div class="topmeta"><span>◷ <b>{now} ICT</b></span><span>✈ <b>VJC123</b><br>A321neo</span><span>⌖ <b>SGN</b><br>Tan Son Nhat</span><span>EN &nbsp; Engineer⌄</span></div></div>
        """,
        unsafe_allow_html=True,
    )


def render_sidebar() -> None:
    items = ["⌂ &nbsp; Home", "▣ &nbsp; Copilot", "▱ &nbsp; Scenarios", "▤ &nbsp; Library", "♢ &nbsp; Effectivity", "✈ &nbsp; Aircraft", "▥ &nbsp; Reports", "▧ &nbsp; Audit", "⚙ &nbsp; Admin"]
    markup = "".join(f'<div class="item {"active" if "Copilot" in item else ""}">{item}</div>' for item in items)
    st.markdown(f'<div class="side">{markup}<div class="state">Data status<br><strong>● Connected</strong><br><br>Last sync<br>09:30 UTC</div></div>', unsafe_allow_html=True)


def render_scenario_buttons() -> str:
    selected = st.session_state.get("scenario", "pack")
    cols = st.columns(4, gap="small")
    for col, (key, scenario) in zip(cols, SCENARIOS.items()):
        with col:
            is_active = key == selected
            st.markdown(
                f'<div class="scenario-label {"selected" if is_active else ""}">' 
                f'{"ACTIVE SCENARIO" if is_active else "DEMO SCENARIO"}</div>',
                unsafe_allow_html=True,
            )
            if st.button(f"{scenario['number']}\n{scenario['label']}", key=f"scenario_{key}"):
                st.session_state.scenario = key
                st.cache_data.clear()
                st.rerun()
    return st.session_state.get("scenario", "pack")


def evidence_html(citations: list[dict]) -> str:
    cards = []
    for citation in citations[:3]:
        doc_id = citation["document_id"]
        title = citation.get("title", "Source document")
        section = citation.get("section") or "Applicable section"
        revision = citation.get("revision") or "Current"
        cards.append(
            f'<div class="citation"><div class="id">▧ &nbsp; {doc_id}</div><div class="meta">{title}</div><span class="pill">{section}</span><span class="pill">{revision}</span><div class="meta">◉ {citation.get("source_authority", "Simulation only")}</div></div>'
        )
    if not cards:
        cards.append('<div class="citation"><div class="id">No matching evidence</div><div class="meta">Adjust the defect context or source filters.</div></div>')
    return '<div class="evidence-title">▧ &nbsp; Cited evidence <span class="count">' + str(len(citations)) + '</span></div>' + "".join(cards)


def render_workspace(scenario: dict, result: dict) -> None:
    citations = result.get("citations", [])
    main, evidence = st.columns([2.1, 1], gap="small")
    with main:
        st.markdown(
            f'''<div class="main-card"><div class="hero-title">{scenario['title']}</div><div class="tags"><span class="tag">✈ &nbsp; {scenario['aircraft']}</span><span class="tag">⌖ &nbsp; {scenario['station']}</span><span class="tag">⚒ &nbsp; ATA {scenario['ata']}</span><span class="tag warn">◷ &nbsp; {scenario['time']}</span></div><div class="alert">⚠ &nbsp; {scenario['alert']} <span class="confidence">{scenario['confidence']} confidence</span></div><div class="assessment"><div class="assessment-row"><span>Likely system</span><b>{'Air conditioning' if scenario['ata']=='21' else 'Cross-system assessment'}</b></div><div class="assessment-row"><span>Dispatch assessment</span><b class="warn">Engineer review required</b></div><div class="assessment-row"><span>Evidence status</span><b class="red">{len(citations)} cited sources retrieved</b></div></div></div>''',
            unsafe_allow_html=True,
        )
        st.markdown('<div style="height:10px"></div>', unsafe_allow_html=True)
        left, right = st.columns([1.8, 0.9], gap="small")
        with left:
            st.markdown('''<div class="trace-card"><div class="trace-title">Grounded assessment trace</div><div class="trace"><div class="trace-step"><div class="dot">1</div>Parse defect<small>✓ Context</small></div><div class="trace-step"><div class="dot">2</div>Retrieve<small>✓ Hybrid</small></div><div class="trace-step"><div class="dot">3</div>Filter effectivity<small>✓ Aircraft</small></div><div class="trace-step"><div class="dot">4</div>Validate revision<small>✓ Current</small></div><div class="trace-step"><div class="dot">5</div>Engineer sign-off<small>Required</small></div></div></div>''', unsafe_allow_html=True)
        with right:
            st.markdown('''<div class="assurance-card"><div class="shield">♢</div><h3>Every claim traceable</h3><p>All outputs are linked to cited source documents.</p><div class="open-button">▧ &nbsp; Open evidence package</div></div>''', unsafe_allow_html=True)
    with evidence:
        st.markdown(f'<div class="evidence-card" style="padding:18px; min-height:580px">{evidence_html(citations)}</div>', unsafe_allow_html=True)


def main() -> None:
    st.set_page_config(page_title="Aileron Copilot for Vietjet", page_icon="plane", layout="wide", initial_sidebar_state="collapsed")
    inject_css()
    render_header()
    shell, work = st.columns([0.78, 6.2], gap="large")
    with shell:
        render_sidebar()
    with work:
        selected_key = render_scenario_buttons()
        scenario = SCENARIOS[selected_key]
        with st.expander("Defect report context", expanded=False):
            question = st.text_area("Engineer report", scenario["summary"], height=90, label_visibility="collapsed")
            if st.button("Run cited assessment", key="run_assessment"):
                st.session_state.custom_question = question
                st.cache_data.clear()
        question = st.session_state.get("custom_question", scenario["summary"])
        try:
            result = request_assessment(question, scenario["aircraft"], scenario["ata"])
        except requests.RequestException:
            result = {"citations": [], "answer": "RAG API is temporarily unavailable."}
        render_workspace(scenario, result)
    st.markdown('<div class="footer-notice"><b>♢</b> &nbsp; Demo data only. Engineer approval required. &nbsp; · &nbsp; Aileron proposes. The licensed engineer decides.</div>', unsafe_allow_html=True)


if __name__ == "__main__":
    main()
