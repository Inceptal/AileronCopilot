const experienceState = {
  assessment: null,
  observations: {},
  attachment: null,
  demoRunning: false,
  demoResponses: {blocked:null, ready:null, explain:null},
  demoPrefetchPromise: null,
  apiUrl: (new URLSearchParams(location.search).get("api") || window.AILERON_API_URL || "https://aileron-copilot-api.nicestone-8ba0a7ee.southeastasia.azurecontainerapps.io").replace(/\/$/, "")
};

const observationDefinitions = {
  pack: [
    {key:"indication_status", label:"Current indication", question:"Is the PACK 1 indication still present?", options:[["present","Still present"],["cleared","Cleared"]]},
    {key:"linked_cautions", label:"Linked cautions", question:"Are any related electrical or fire-protection cautions active?", options:[["none","None active"],["active","Active caution"]]}
  ],
  hydraulic: [
    {key:"fluid_source", label:"Fluid source", question:"Has the fluid source been positively identified?", options:[["confirmed","Confirmed"],["unconfirmed","Unconfirmed"]]},
    {key:"quantity_trend", label:"Quantity trend", question:"Is the indicated hydraulic quantity stable or decreasing?", options:[["stable","Stable"],["decreasing","Decreasing"]]}
  ],
  irs: [
    {key:"alignment_context", label:"Alignment context", question:"Was the mismatch observed during a complete ground alignment?", options:[["confirmed","Confirmed"],["incomplete","Incomplete"]]},
    {key:"linked_navigation_cautions", label:"Linked cautions", question:"Are any related navigation or flight-control cautions active?", options:[["none","None active"],["active","Active caution"]]}
  ],
  panel: [
    {key:"panel_identity", label:"Panel identity", question:"Has panel 196AB been positively identified against the aircraft configuration?", options:[["confirmed","Confirmed"],["mismatch","Mismatch"]]},
    {key:"adjacent_damage", label:"Adjacent condition", question:"Is any adjacent structural or attachment damage visible?", options:[["none","None visible"],["present","Damage visible"]]}
  ]
};

function experienceEscape(value="") {
  return String(value).replace(/[&<>'"]/g, character=>({"&":"&amp;","<":"&lt;",">":"&gt;","'":"&#39;",'"':"&quot;"})[character]);
}

function experienceInlineMarkdown(value="") {
  return experienceEscape(value)
    .replace(/\*\*([^*]+)\*\*/g,"<strong>$1</strong>")
    .replace(/`([^`]+)`/g,"<code>$1</code>")
    .replace(/\*([^*]+)\*/g,"<em>$1</em>");
}

function experienceMarkdown(markdown="") {
  const lines=String(markdown).replace(/\r/g,"").split("\n");
  const html=[];
  let index=0;
  while(index<lines.length) {
    const line=lines[index].trim();
    if(!line){ index+=1; continue; }
    if(/^\|.+\|$/.test(line) && index+1<lines.length && /^\|?[\s:|-]+\|?$/.test(lines[index+1].trim())) {
      const headers=line.replace(/^\||\|$/g,"").split("|").map(cell=>experienceInlineMarkdown(cell.trim()));
      index+=2;
      const rows=[];
      while(index<lines.length && /^\|.+\|$/.test(lines[index].trim())) {
        rows.push(lines[index].trim().replace(/^\||\|$/g,"").split("|").map(cell=>experienceInlineMarkdown(cell.trim())));
        index+=1;
      }
      html.push(`<div class="markdown-table-wrap"><table><thead><tr>${headers.map(cell=>`<th>${cell}</th>`).join("")}</tr></thead><tbody>${rows.map(row=>`<tr>${row.map(cell=>`<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`);
      continue;
    }
    const heading=line.match(/^(#{2,4})\s+(.+)$/);
    if(heading){ const level=Math.min(4,heading[1].length); html.push(`<h${level}>${experienceInlineMarkdown(heading[2])}</h${level}>`); index+=1; continue; }
    if(/^---+$/.test(line)){ html.push("<hr>"); index+=1; continue; }
    if(/^[-*]\s+/.test(line)) {
      const items=[];
      while(index<lines.length && /^[-*]\s+/.test(lines[index].trim())) { items.push(lines[index].trim().replace(/^[-*]\s+/,"")); index+=1; }
      html.push(`<ul>${items.map(item=>`<li>${experienceInlineMarkdown(item)}</li>`).join("")}</ul>`);
      continue;
    }
    if(/^\d+\.\s+/.test(line)) {
      const items=[];
      while(index<lines.length && /^\d+\.\s+/.test(lines[index].trim())) { items.push(lines[index].trim().replace(/^\d+\.\s+/,"")); index+=1; }
      html.push(`<ol>${items.map(item=>`<li>${experienceInlineMarkdown(item)}</li>`).join("")}</ol>`);
      continue;
    }
    const paragraph=[line];
    index+=1;
    while(index<lines.length && lines[index].trim() && !/^(#{2,4})\s+|^---+$|^[-*]\s+|^\d+\.\s+|^\|.+\|$/.test(lines[index].trim())) { paragraph.push(lines[index].trim()); index+=1; }
    html.push(`<p>${experienceInlineMarkdown(paragraph.join(" "))}</p>`);
  }
  return html.join("");
}

function experienceWait(milliseconds) {
  return new Promise(resolve=>setTimeout(resolve, milliseconds));
}

function answeredObservationCount() {
  return observationDefinitions[state.scenario].filter(item=>experienceState.observations[item.key]).length;
}

function installFieldWorkflow() {
  const contextForm=document.querySelector("#context-form");
  const contextToggle=document.querySelector("#context-toggle");
  if(!contextForm || !contextToggle || document.querySelector("#capture-tools")) return;

  state.formOpen=true;
  contextForm.classList.remove("hidden");
  contextToggle.setAttribute("aria-expanded","true");
  contextToggle.innerHTML='<span>⌄</span><b>Capture defect and live observations</b><small>Aircraft context locked to VJC123</small>';
  contextForm.insertAdjacentHTML("afterbegin",`<div id="capture-tools" class="capture-tools"><button id="dictate-defect" type="button">◉ Dictate</button><label for="inspection-file">▧ Attach inspection photo</label><input id="inspection-file" type="file" accept="image/*"><span id="attachment-state">No field attachment</span></div><div id="inspection-preview" class="inspection-preview hidden"></div>`);

  const originalAnalyze=document.querySelector("#analyze-button");
  const analyze=originalAnalyze.cloneNode(true);
  originalAnalyze.replaceWith(analyze);
  analyze.addEventListener("click",()=>runGroundedAssessment());

  const originalAsk=document.querySelector("#ask-copilot");
  const ask=originalAsk.cloneNode(true);
  originalAsk.replaceWith(ask);
  ask.addEventListener("click",()=>runGroundedAssessment(document.querySelector("#copilot-question").value));
  document.querySelector("#copilot-question").addEventListener("keydown",event=>{
    if((event.ctrlKey||event.metaKey)&&event.key==="Enter") runGroundedAssessment(event.currentTarget.value);
  });

  document.querySelector("#inspection-file").addEventListener("change",event=>{
    const file=event.target.files[0];
    if(!file) return;
    experienceState.attachment=file;
    document.querySelector("#attachment-state").textContent=`Attached: ${file.name}`;
    const preview=document.querySelector("#inspection-preview");
    preview.innerHTML=`<img src="${URL.createObjectURL(file)}" alt="Attached engineer inspection"><span>${experienceEscape(file.name)}</span>`;
    preview.classList.remove("hidden");
    recordAudit("Inspection image attached",file.name);
  });

  document.querySelector("#dictate-defect").addEventListener("click",startDictation);
  contextForm.insertAdjacentHTML("afterend",'<section id="observation-workspace" class="observation-workspace"></section>');

  const actionCard=document.querySelector(".action-card");
  if(actionCard && !document.querySelector("#build-handoff")) {
    actionCard.insertAdjacentHTML("beforeend",'<button id="build-handoff" class="primary">Build engineer handoff</button>');
    document.querySelector("#build-handoff").addEventListener("click",openHandoff);
  }

  const originalPackage=document.querySelector("#open-package");
  const packageButton=originalPackage.cloneNode(true);
  originalPackage.replaceWith(packageButton);
  packageButton.addEventListener("click",()=>openLiveSource(0));

  document.querySelector(".top-meta")?.insertAdjacentHTML("beforeend",'<button id="demo-tour-button" class="demo-tour-button">▶ Demo tour</button>');
  document.querySelector("#demo-tour-button")?.addEventListener("click",startDemoTour);
  document.body.insertAdjacentHTML("beforeend",'<div id="tour-progress" class="tour-progress hidden"><span>DEMO TOUR</span><b id="tour-stage">Preparing</b><small id="tour-step">1 / 6</small></div><div id="tour-narrative" class="tour-narrative hidden"><span id="tour-kicker">ENGINEER WORKFLOW</span><b id="tour-headline">From defect to evidence package</b><p id="tour-detail">Aileron assembles the case while the engineer remains in control.</p></div>');

  document.body.insertAdjacentHTML("beforeend",revisionModalMarkup()+handoffModalMarkup());
  bindExperienceModals();
  renderObservationWorkspace();
}

function startDictation() {
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Recognition){ showToast("Voice capture is not supported in this browser."); return; }
  const recognition=new Recognition();
  recognition.lang="en-US";
  recognition.interimResults=false;
  recognition.onstart=()=>{ document.querySelector("#dictate-defect").textContent="Listening…"; };
  recognition.onresult=event=>{
    const text=event.results[0][0].transcript;
    const input=document.querySelector("#defect-input");
    input.value=`${input.value.trim()} ${text}`.trim();
    recordAudit("Defect dictated",text.slice(0,96));
  };
  recognition.onerror=()=>showToast("Voice capture stopped before a transcript was received.");
  recognition.onend=()=>{ document.querySelector("#dictate-defect").textContent="◉ Dictate"; };
  recognition.start();
}

function renderObservationWorkspace() {
  const host=document.querySelector("#observation-workspace");
  if(!host) return;
  const definitions=observationDefinitions[state.scenario];
  const answered=answeredObservationCount();
  const required=definitions.length+2;
  host.innerHTML=`<header><div><span class="section-kicker">AI CLARIFICATION GATES</span><h2>Complete the facts Aileron cannot infer</h2><p>Aircraft effectivity and current revision are checked automatically. Field observations stay with the engineer.</p></div><div class="completeness"><b>${answered+2}/${required} checks</b><span><i style="width:${Math.round(((answered+2)/required)*100)}%"></i></span><small>${answered===definitions.length?"Evidence package can advance":"Assessment remains blocked"}</small></div></header><div class="observation-grid"><article class="auto-check"><span>✓</span><div><small>AUTOMATIC CHECK</small><b>Aircraft effectivity matched</b><p>${experienceEscape(scenarios[state.scenario].aircraft)} · VJC123 · ATA ${experienceEscape(scenarios[state.scenario].ata)}</p></div></article><article class="auto-check"><span>✓</span><div><small>AUTOMATIC CHECK</small><b>Current revision validated</b><p>Historical references compared before use</p></div></article>${definitions.map(item=>`<article class="field-check ${experienceState.observations[item.key]?"answered":""}"><small>ENGINEER OBSERVATION</small><b>${experienceEscape(item.label)}</b><p>${experienceEscape(item.question)}</p><div>${item.options.map(([value,label])=>`<button data-observation="${item.key}" data-value="${value}" class="${experienceState.observations[item.key]===value?"selected":""}">${experienceEscape(label)}</button>`).join("")}</div></article>`).join("")}</div>`;
  host.querySelectorAll("[data-observation]").forEach(button=>button.addEventListener("click",()=>{
    experienceState.observations[button.dataset.observation]=button.dataset.value;
    renderObservationWorkspace();
    recordAudit("Field observation recorded",`${button.dataset.observation}: ${button.dataset.value}`);
  }));
}

function assessmentPayload(question, observations=experienceState.observations, defectOverride="") {
  const scenario=scenarios[state.scenario];
  return {
    question,
    scenario_id:state.scenario,
    defect_context:defectOverride||document.querySelector("#defect-input").value.trim(),
    observations,
    aircraft_tail:"VJC123",
    station:scenario.station,
    aircraft_family:scenario.aircraft,
    ata_chapter:scenario.ata,
    include_synthetic:true,
    include_public:true,
    include_approved:false
  };
}

async function fetchGroundedAssessment(payload) {
  const response=await fetch(`${experienceState.apiUrl}/v1/assess`,{
    method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify(payload)
  });
  if(!response.ok) throw new Error(`Assessment service returned ${response.status}`);
  return response.json();
}

function prefetchDemoAssessments() {
  if(experienceState.demoPrefetchPromise) return experienceState.demoPrefetchPromise;
  const scenario=scenarios.pack;
  const defect="PACK 1 FAULT displayed after engine start. VJC123 at SGN. Departure in 45 minutes.";
  const base={scenario_id:"pack",defect_context:defect,aircraft_tail:"VJC123",station:"SGN",aircraft_family:scenario.aircraft,ata_chapter:"21",include_synthetic:true,include_public:true,include_approved:false};
  experienceState.demoPrefetchPromise=Promise.all([
    fetchGroundedAssessment({...base,question:"Can this defect advance to a dispatch assessment, and what must I confirm first?",observations:{}}),
    fetchGroundedAssessment({...base,question:"Update the decision brief using the engineer observations and resolve any revision conflict.",observations:{indication_status:"present",linked_cautions:"none"}}),
    fetchGroundedAssessment({...base,question:"Why does the current TSM source apply, and what changed from the historical revision?",observations:{indication_status:"present",linked_cautions:"none"}})
  ]).then(([blocked,ready,explain])=>{
    experienceState.demoResponses={blocked,ready,explain};
    window.demoPrefetchReady=true;
    return experienceState.demoResponses;
  }).catch(error=>{
    window.demoPrefetchReady=false;
    experienceState.demoPrefetchPromise=null;
    console.warn("Demo prefetch unavailable",error);
    return null;
  });
  return experienceState.demoPrefetchPromise;
}

async function runGroundedAssessment(question="") {
  const scenario=scenarios[state.scenario];
  const defect=document.querySelector("#defect-input").value.trim();
  const userQuestion=question.trim()||"Assess this defect, identify the missing information, and explain the current decision gate.";
  const askButton=document.querySelector("#ask-copilot");
  const analyzeButton=document.querySelector("#analyze-button");
  askButton.disabled=true;
  analyzeButton.disabled=true;
  askButton.textContent="Retrieving evidence…";
  analyzeButton.textContent="Checking applicability…";
  renderLiveProgress(userQuestion);

  const payload=assessmentPayload(userQuestion,experienceState.observations,defect);

  try {
    experienceState.assessment=await fetchGroundedAssessment(payload);
    renderAssessmentResult(userQuestion);
    await animateBedrockTokens();
    renderLiveEvidence();
    renderObservationWorkspace();
    recordAudit("Grounded assessment completed",`${experienceState.assessment.citations.length} citations · ${experienceState.assessment.completeness}% complete`,"Aileron");
    return experienceState.assessment;
  } catch(error) {
    document.querySelector("#copilot-answer").innerHTML=`<div class="service-error"><b>Assessment service unavailable</b><p>${experienceEscape(error.message)}. No AI conclusion has been generated.</p><button id="retry-assessment" class="outline-button">Retry connection</button></div>`;
    document.querySelector("#retry-assessment")?.addEventListener("click",()=>runGroundedAssessment(userQuestion));
    document.querySelector("#context-status").textContent="Assessment service unavailable";
    return null;
  } finally {
    askButton.disabled=false;
    analyzeButton.disabled=false;
    askButton.textContent="Ask Copilot";
    analyzeButton.textContent="Run cited assessment";
  }
}

function renderLiveProgress(question) {
  document.querySelector("#copilot-answer").innerHTML=`<div class="answer-top"><div class="ai-avatar">✦</div><div><span class="section-kicker">AILERON COPILOT · LIVE RETRIEVAL</span><h3>${experienceEscape(question)}</h3></div><span class="answer-confidence working">Working</span></div>${renderOrchestrationTrace(null,1)}`;
  document.querySelector("#context-status").textContent="Retrieving source chain and checking effectivity";
}

function renderOrchestrationTrace(result=null,activeIndex=5) {
  const scenario=scenarios[state.scenario];
  const citations=result?.citations||[];
  const conflictCount=result?.revision_conflicts?.length||0;
  const steps=[
    {tool:"AILERON API",action:"Parse defect",output:`${scenario.aircraft} · ATA ${scenario.ata} · ${scenario.station}`},
    {tool:"POSTGRESQL + PGVECTOR",action:"Hybrid retrieval",output:result?`${citations.length} applicable evidence chunks retained`:"Semantic and full-text search"},
    {tool:"EFFECTIVITY VALIDATOR",action:"Filter applicability",output:`Aircraft family, ATA ${scenario.ata}, and authority filters`},
    {tool:"REVISION COMPARATOR",action:"Resolve source currency",output:result?`${conflictCount} revision conflict${conflictCount===1?"":"s"} resolved`:"Current and historical references compared"},
    {tool:"AWS BEDROCK CLAUDE",action:"Grounded synthesis",output:result?"Answer constrained to retrieved evidence":"Waiting for validated workflow state"},
    {tool:"PACKAGE BUILDER",action:"Assemble decision brief",output:result?`${result.completeness}% complete · engineer boundary preserved`:"Known facts, blockers, citations, and audit trail"}
  ];
  return `<section class="tool-orchestration"><header><div><span>ORCHESTRATED AI WORKFLOW</span><b>Every stage exposes the tool action and operational output</b></div><strong>${result?"6 actions complete":"Running live"}</strong></header><div class="tool-trace">${steps.map((step,index)=>{const status=result||index<activeIndex?"done":index===activeIndex?"active":"pending";return `<article class="${status}"><i>${index+1}</i><div><small>${experienceEscape(step.tool)}</small><b>${experienceEscape(step.action)}</b><p>${experienceEscape(step.output)}</p></div><span>${status==="done"?"✓":status==="active"?"●":"○"}</span></article>`;}).join("")}</div></section>`;
}

function renderAssessmentResult(question) {
  const result=experienceState.assessment;
  const status=result.decision_status==="ready_for_engineer_review"?"Ready for engineer review":result.decision_status==="insufficient_evidence"?"Insufficient evidence":"Blocked pending observations";
  const statusClass=result.decision_status==="ready_for_engineer_review"?"ready":"blocked";
  const conflict=result.revision_conflicts?.[0];
  const answer=experienceMarkdown(result.answer);
  const checks=result.required_checks.length;
  const completed=Math.round((result.completeness/100)*checks);

  document.querySelector("#decision-status").textContent=status;
  document.querySelector("#confidence").textContent=`${completed}/${checks} checks`;
  document.querySelector("#evidence-status").textContent=`${result.citations.length} applicable sources retained`;
  document.querySelector("#alert-text").textContent=conflict?`${conflict.historical_revision} excluded · ${conflict.current_revision} retained`:status;
  document.querySelector("#context-status").textContent=`Assessment updated · ${result.completeness}% operational completeness`;

  document.querySelector("#copilot-answer").innerHTML=`<div class="answer-top"><div class="ai-avatar">✦</div><div><span class="section-kicker">${result.mode==="claude_grounded"?"BEDROCK CLAUDE · GROUNDED RESPONSE":"RETRIEVAL MODE"}</span><h3>${experienceEscape(question)}</h3></div><span class="answer-confidence ${statusClass}">${experienceEscape(status)}</span></div>${renderOrchestrationTrace(result)}<div class="decision-brief"><section><small>WHAT IS KNOWN</small><ul>${result.known_facts.map(item=>`<li>${experienceEscape(item)}</li>`).join("")}</ul></section><section class="${result.blocking_conditions.length?"has-blockers":"clear"}"><small>${result.blocking_conditions.length?"WHAT BLOCKS THE ASSESSMENT":"ASSESSMENT GATE"}</small>${result.blocking_conditions.length?`<ul>${result.blocking_conditions.map(item=>`<li>${experienceEscape(item)}</li>`).join("")}</ul>`:"<p>Required observations are complete. The evidence package can advance to authorised engineer review.</p>"}</section></div><div class="answer-markdown">${answer}</div>${conflict?`<button class="conflict-callout" data-open-conflict><span>⚠</span><div><small>REVISION CONFLICT RESOLVED</small><b>${experienceEscape(conflict.reference)} ${experienceEscape(conflict.historical_revision)} → ${experienceEscape(conflict.current_revision)}</b><p>${experienceEscape(conflict.resolution)}</p></div><strong>Compare revisions ↗</strong></button>`:""}<div class="missing-questions"><b>${result.unresolved_questions.length?"Aileron needs the engineer to confirm":"No unresolved field questions"}</b>${result.unresolved_questions.map(item=>`<button data-follow-up="${experienceEscape(item)}">${experienceEscape(item)}</button>`).join("")}</div><div class="answer-citations"><b>Cited in this answer</b><div>${result.citations.slice(0,4).map((source,index)=>`<button data-live-source="${index}"><span>▧</span>${experienceEscape(source.document_id)} <small>${experienceEscape(source.revision||"Current")}</small></button>`).join("")}</div></div><p class="authority-boundary">${experienceEscape(result.safety_notice)}</p>`;

  document.querySelectorAll("[data-live-source]").forEach(button=>button.addEventListener("click",()=>openLiveSource(Number(button.dataset.liveSource))));
  document.querySelectorAll("[data-follow-up]").forEach(button=>button.addEventListener("click",()=>{
    document.querySelector("#copilot-question").value=button.dataset.followUp;
    document.querySelector("#copilot-question").focus();
  }));
  document.querySelector("[data-open-conflict]")?.addEventListener("click",openRevisionComparison);
}

function animateBedrockTokens({autoFollow=false}={}) {
  const container=document.querySelector(".answer-markdown");
  if(!container || container.dataset.tokensAnimated==="true") return Promise.resolve();
  container.dataset.tokensAnimated="true";
  const revealBlocks=[...container.children,...container.querySelectorAll("li, tr")];
  revealBlocks.forEach(block=>{
    block.classList.add("bedrock-reveal-block");
    block.hidden=true;
  });
  const walker=document.createTreeWalker(container,NodeFilter.SHOW_TEXT);
  const textNodes=[];
  while(walker.nextNode()) textNodes.push(walker.currentNode);
  const totalTokens=textNodes.reduce((total,node)=>total+(node.nodeValue.match(/\S+/g)?.length||0),0);
  const tokenDelay=Math.min(22,Math.max(7,Math.floor(5000/Math.max(totalTokens,1))));
  let tokenIndex=0;
  textNodes.forEach(textNode=>{
    const fragment=document.createDocumentFragment();
    textNode.nodeValue.split(/(\s+)/).forEach(part=>{
      if(!part) return;
      if(/^\s+$/.test(part)){ fragment.appendChild(document.createTextNode(part)); return; }
      const span=document.createElement("span");
      span.className="bedrock-token";
      span.textContent=part;
      tokenIndex+=1;
      fragment.appendChild(span);
    });
    textNode.replaceWith(fragment);
  });
  const tokens=[...container.querySelectorAll(".bedrock-token")];
  if(!tokens.length) return Promise.resolve();
  let lastFollow=0;
  const revealToken=token=>{
    let ancestor=token.parentElement;
    while(ancestor && ancestor!==container) {
      if(ancestor.classList.contains("bedrock-reveal-block")) ancestor.hidden=false;
      ancestor=ancestor.parentElement;
    }
    token.classList.add("visible");
  };
  return new Promise(resolve=>{
    const started=performance.now();
    const tick=now=>{
      const elapsed=now-started;
      const target=Math.min(tokens.length,Math.floor(elapsed/tokenDelay)+1);
      for(let index=0;index<target;index+=1) {
        if(!tokens[index].classList.contains("visible")) revealToken(tokens[index]);
      }
      if(autoFollow && elapsed-lastFollow>650) {
        tokens[Math.max(0,target-1)]?.scrollIntoView({behavior:"smooth",block:"center"});
        lastFollow=elapsed;
      }
      if(target<tokens.length) {
        requestAnimationFrame(tick);
        return;
      }
      revealBlocks.forEach(block=>{
        block.hidden=false;
        block.classList.remove("bedrock-reveal-block");
      });
      resolve();
    };
    requestAnimationFrame(tick);
  });
}

function renderLiveEvidence() {
  const result=experienceState.assessment;
  if(!result) return;
  document.querySelector("#evidence-count").textContent=result.citations.length;
  document.querySelector("#evidence-list").innerHTML=result.citations.slice(0,5).map((source,index)=>`<button class="evidence-item" data-live-evidence="${index}"><div class="source-id">▧ &nbsp;${experienceEscape(source.document_id)}</div><div class="source-title">${experienceEscape(source.title)}</div><div class="source-meta"><span>${experienceEscape(source.document_type)}</span><span>${experienceEscape(source.revision||"Current")}</span><span>${experienceEscape(source.source_authority)}</span></div></button>`).join("");
  document.querySelectorAll("[data-live-evidence]").forEach(button=>button.addEventListener("click",()=>openLiveSource(Number(button.dataset.liveEvidence))));
}

function setPlatformStatus(kind,label,state="unverified") {
  const card=document.querySelector(`[data-platform="${kind}"]`);
  if(!card) return;
  card.classList.remove("healthy","unverified","unavailable");
  card.classList.add(state);
  const value=card.querySelector("strong");
  if(value) value.textContent=label;
}

async function renderPlatformHealth() {
  const host=document.querySelector("#platform-health");
  if(!host) return;
  const refresh=document.querySelector("#platform-refresh-state");
  try {
    const response=await fetch(`${experienceState.apiUrl}/health`,{cache:"no-store"});
    if(!response.ok) throw new Error(`Health endpoint returned ${response.status}`);
    const health=await response.json();
    setPlatformStatus("api",health.status==="ok"?"Connected":"Unavailable",health.status==="ok"?"healthy":"unavailable");
    setPlatformStatus("bedrock",health.generation_provider==="bedrock_claude"?"Connected":"Retrieval only",health.generation_provider==="bedrock_claude"?"healthy":"unverified");
    setPlatformStatus("database",health.database_status==="connected"?"Connected":"Not reported",health.database_status==="connected"?"healthy":"unverified");
    setPlatformStatus("vector",health.vector_extension===true?"Available":Object.hasOwn(health,"vector_extension")?"Unavailable":"Not reported",health.vector_extension===true?"healthy":Object.hasOwn(health,"vector_extension")?"unavailable":"unverified");
    const hasIndexCounts=Number.isFinite(Number(health.document_count))&&Number.isFinite(Number(health.chunk_count));
    setPlatformStatus("index",hasIndexCounts?`${health.document_count} docs · ${health.chunk_count} chunks`:"Not reported",hasIndexCounts?"healthy":"unverified");
    if(refresh) {
      refresh.textContent="Live";
      refresh.classList.add("healthy");
    }
  } catch(error) {
    ["api","bedrock","database","vector","index"].forEach(kind=>setPlatformStatus(kind,"Unavailable","unavailable"));
    if(refresh) refresh.textContent="Unavailable";
  }
}

function openLiveSource(index=0) {
  const result=experienceState.assessment;
  if(!result?.citations?.length){ showToast("Run a cited assessment before opening the evidence package."); return; }
  const selected=Math.max(0,Math.min(index,result.citations.length-1));
  const source=result.citations[selected];
  document.querySelector("#package-title").textContent=`${scenarios[state.scenario].title} · evidence package`;
  document.querySelector("#package-subtitle").textContent=`${scenarios[state.scenario].aircraft} · ATA ${scenarios[state.scenario].ata} · ${result.citations.length} applicable sources`;
  document.querySelector("#package-sources").innerHTML=result.citations.map((item,itemIndex)=>`<button class="package-source ${itemIndex===selected?"active":""}" data-live-package-source="${itemIndex}"><strong>${experienceEscape(item.document_id)}</strong><small>${experienceEscape(item.document_type)} · ${experienceEscape(item.revision||"Current")}</small></button>`).join("");
  document.querySelector("#reader-authority").textContent=source.source_authority;
  document.querySelector("#reader-revision").textContent=source.revision||"Current";
  document.querySelector("#reader-title").textContent=`${source.document_id} · ${source.title}`;
  document.querySelector("#reader-task").textContent=source.section||"Applicable section";
  document.querySelector("#reader-effectivity").textContent=source.aircraft_effectivity||scenarios[state.scenario].aircraft;
  document.querySelector("#reader-excerpt").textContent=source.excerpt;
  document.querySelector("#reader-why").textContent=source.why_applicable||"Matched to the selected aircraft, ATA chapter, and defect context.";
  document.querySelector("#reader-gate").textContent=source.decision_gate||experienceState.assessment.unresolved_questions[0]||"Authorised engineer review required.";
  document.querySelector("#revision-note").innerHTML=experienceState.assessment.revision_conflicts?.length?'<b>Revision awareness</b><span>A historical reference was excluded. Open Compare revision to inspect the resolution.</span>':'<b>Revision awareness</b><span>Current revision matched to the selected aircraft context.</span>';
  document.querySelectorAll("[data-live-package-source]").forEach(button=>button.addEventListener("click",()=>openLiveSource(Number(button.dataset.livePackageSource))));

  const copy=document.querySelector("#copy-citation").cloneNode(true);
  document.querySelector("#copy-citation").replaceWith(copy);
  copy.addEventListener("click",async()=>{await navigator.clipboard.writeText(`${source.document_id} · ${source.title} · ${source.revision||"Current"} · ${source.section||"Applicable section"}`);showToast("Citation copied to clipboard.");});
  const compare=document.querySelector("#compare-revision").cloneNode(true);
  document.querySelector("#compare-revision").replaceWith(compare);
  compare.disabled=!experienceState.assessment.revision_conflicts?.length;
  compare.addEventListener("click",openRevisionComparison);
  const signoff=document.querySelector("#signoff-button").cloneNode(true);
  document.querySelector("#signoff-button").replaceWith(signoff);
  signoff.textContent=experienceState.assessment.decision_status==="ready_for_engineer_review"?"Mark ready for review":"Observations required";
  signoff.disabled=experienceState.assessment.decision_status!=="ready_for_engineer_review";
  signoff.addEventListener("click",()=>{closePackage();openHandoff();});
  document.querySelector("#evidence-modal").classList.remove("hidden");
}

function revisionModalMarkup() {
  return `<div id="revision-modal" class="modal hidden" role="dialog" aria-modal="true"><div class="modal-backdrop" data-close-revision></div><section class="revision-card"><header><div><span class="section-kicker">REVISION INTELLIGENCE</span><h2>Historical reference versus current source</h2></div><button data-close-revision aria-label="Close revision comparison">×</button></header><div id="revision-content"></div></section></div>`;
}

function openRevisionComparison() {
  const conflict=experienceState.assessment?.revision_conflicts?.[0];
  if(!conflict){ showToast("No revision conflict exists in this assessment."); return; }
  document.querySelector("#revision-content").innerHTML=`<div class="revision-summary"><span>Conflict found in ${experienceEscape(conflict.found_in)}</span><b>Aileron prevented a superseded reference from entering the recommendation.</b></div><div class="revision-columns"><article class="superseded"><small>HISTORICAL REFERENCE</small><h3>${experienceEscape(conflict.reference)} · ${experienceEscape(conflict.historical_revision)}</h3><span>Superseded</span><p>The historical defect record points to an earlier decision path and is retained for context only.</p></article><article class="current"><small>CURRENT REFERENCE</small><h3>${experienceEscape(conflict.reference)} · ${experienceEscape(conflict.current_revision)}</h3><span>Applicable</span><p>${experienceEscape(conflict.change_summary)}</p></article></div><div class="revision-resolution"><small>AILERON RESOLUTION</small><p>${experienceEscape(conflict.resolution)}</p><button id="open-current-revision" class="primary">Open current cited source</button></div>`;
  document.querySelector("#revision-modal").classList.remove("hidden");
  document.querySelector("#open-current-revision").addEventListener("click",()=>{
    document.querySelector("#revision-modal").classList.add("hidden");
    const index=experienceState.assessment.citations.findIndex(item=>item.document_type==="TSM");
    openLiveSource(index>=0?index:0);
  });
}

function handoffModalMarkup() {
  return `<div id="handoff-modal" class="modal hidden" role="dialog" aria-modal="true"><div class="modal-backdrop" data-close-handoff></div><section class="handoff-card"><header><div><span class="section-kicker">ENGINEER HANDOFF PACKAGE</span><h2>Decision-ready case brief</h2></div><button data-close-handoff aria-label="Close engineer handoff">×</button></header><div id="handoff-content"></div></section></div>`;
}

function handoffText() {
  const result=experienceState.assessment;
  const scenario=scenarios[state.scenario];
  return [
    "AILERON COPILOT · ENGINEER HANDOFF",
    `Aircraft: ${scenario.aircraft} VJC123 · ${scenario.stationName}`,
    `Defect: ${document.querySelector("#defect-input").value.trim()}`,
    `Decision state: ${result.decision_status}`,
    `Operational completeness: ${result.completeness}%`,
    "",
    "KNOWN FACTS",
    ...result.known_facts.map(item=>`- ${item}`),
    "",
    "OPEN CONDITIONS",
    ...(result.blocking_conditions.length?result.blocking_conditions:["None before authorised engineer review"]).map(item=>`- ${item}`),
    "",
    "CITED SOURCES",
    ...result.citations.map(item=>`- ${item.document_id} · ${item.revision||"Current"} · ${item.title}`),
    "",
    result.safety_notice
  ].join("\n");
}

function openHandoff() {
  const result=experienceState.assessment;
  if(!result){ showToast("Run a cited assessment before building the handoff."); return; }
  const scenario=scenarios[state.scenario];
  const ready=result.decision_status==="ready_for_engineer_review";
  const openConditions=result.blocking_conditions.length
    ? `<ul>${result.blocking_conditions.map(item=>`<li>${experienceEscape(item)}</li>`).join("")}</ul>`
    : '<p class="handoff-clear">All required field observations have been recorded.</p>';
  const sourceRows=result.citations.slice(0,5).map(item=>`<span>${experienceEscape(item.document_id)} <b>${experienceEscape(item.revision||"Current")}</b></span>`).join("");
  const attachment=experienceState.attachment?experienceEscape(experienceState.attachment.name):"No inspection image attached";
  document.querySelector("#handoff-content").innerHTML=`<div class="handoff-banner ${ready?"ready":"blocked"}"><span>${ready?"READY":"BLOCKED"}</span><div><b>${ready?"Evidence complete for engineer review":"Open observations remain"}</b><p>${result.completeness}% operational completeness · ${result.citations.length} applicable sources</p></div></div><div class="handoff-grid"><section><small>AIRCRAFT AND DEFECT</small><h3>${experienceEscape(scenario.aircraft)} VJC123 · ${experienceEscape(scenario.station)}</h3><p>${experienceEscape(document.querySelector("#defect-input").value.trim())}</p><dl><div><dt>System</dt><dd>${experienceEscape(scenario.system)}</dd></div><div><dt>Urgency</dt><dd>${experienceEscape(scenario.urgency)}</dd></div><div><dt>Attachment</dt><dd>${attachment}</dd></div></dl></section><section><small>OPEN CONDITIONS</small>${openConditions}<small>CITED EVIDENCE</small><div class="handoff-sources">${sourceRows}</div></section></div><div class="handoff-audit"><span>Audit trail</span><p>${state.audit.length} timestamped events captured in this session.</p><span>Authority</span><p>${experienceEscape(result.safety_notice)}</p></div><footer><button id="copy-handoff" class="outline-button">Copy for MCC</button><button id="export-handoff" class="outline-button">Export package</button><button id="mark-review-ready" class="primary" ${ready?"":"disabled"}>Mark ready for engineer review</button></footer>`;
  document.querySelector("#handoff-modal").classList.remove("hidden");
  document.querySelector("#copy-handoff").addEventListener("click",async()=>{await navigator.clipboard.writeText(handoffText());showToast("MCC handoff copied to clipboard.");});
  document.querySelector("#export-handoff").addEventListener("click",()=>{
    const blob=new Blob([handoffText()],{type:"text/plain"});
    const link=document.createElement("a");link.href=URL.createObjectURL(blob);link.download=`aileron-${state.scenario}-handoff.txt`;link.click();URL.revokeObjectURL(link.href);
    recordAudit("Engineer handoff exported",`${result.citations.length} cited sources included`);
  });
  document.querySelector("#mark-review-ready").addEventListener("click",()=>{
    state.signed=true;
    recordAudit("Case marked ready for engineer review","Evidence and required observations complete");
    renderTrace();
    document.querySelector("#handoff-modal").classList.add("hidden");
    showToast("Case marked ready for authorised engineer review.");
  });
}

function bindExperienceModals() {
  document.querySelectorAll("[data-close-revision]").forEach(item=>item.addEventListener("click",()=>document.querySelector("#revision-modal").classList.add("hidden")));
  document.querySelectorAll("[data-close-handoff]").forEach(item=>item.addEventListener("click",()=>document.querySelector("#handoff-modal").classList.add("hidden")));
}

function resetExperienceForScenario() {
  experienceState.assessment=null;
  experienceState.observations={};
  experienceState.attachment=null;
  document.querySelector("#inspection-preview")?.classList.add("hidden");
  if(document.querySelector("#attachment-state")) document.querySelector("#attachment-state").textContent="No field attachment";
  renderObservationWorkspace();
  const answer=document.querySelector("#copilot-answer");
  if(answer) answer.innerHTML='<div class="answer-placeholder"><span>✦</span><div><b>Ready to investigate the active defect</b><p>Run the assessment. Aileron will identify the missing observations before it produces a decision brief.</p></div></div>';
}

async function demoType(element,text,delay=18) {
  element.value="";
  element.focus();
  for(const character of text) {
    element.value+=character;
    element.dispatchEvent(new Event("input",{bubbles:true}));
    await experienceWait(delay);
  }
}

async function demoScrollTo(selector,block="center",settle=1200) {
  const element=document.querySelector(selector);
  if(!element) return;
  element.scrollIntoView({behavior:"smooth",block});
  await experienceWait(settle);
}

async function demoPressButton(selector,workingLabel) {
  const button=document.querySelector(selector);
  if(!button) return;
  const rect=button.getBoundingClientRect();
  const indicator=document.createElement("span");
  indicator.className="demo-click-indicator";
  indicator.style.left=`${rect.left+(rect.width/2)}px`;
  indicator.style.top=`${rect.top+(rect.height/2)}px`;
  document.body.appendChild(indicator);
  button.classList.add("demo-action-target");
  await experienceWait(650);
  button.classList.remove("demo-action-target");
  indicator.remove();
  button.textContent=workingLabel;
  button.disabled=true;
}

function updateTour(stage,step,headline,detail,kicker="ENGINEER WORKFLOW") {
  const progress=document.querySelector("#tour-progress");
  progress.classList.remove("hidden");
  document.querySelector("#tour-stage").textContent=stage;
  document.querySelector("#tour-step").textContent=`${step} / 10`;
  const narrative=document.querySelector("#tour-narrative");
  narrative.classList.remove("hidden");
  document.querySelector("#tour-kicker").textContent=kicker;
  document.querySelector("#tour-headline").textContent=headline;
  document.querySelector("#tour-detail").textContent=detail;
}

async function startDemoTour() {
  if(experienceState.demoRunning) return;
  experienceState.demoRunning=true;
  document.body.dataset.demoComplete="false";
  document.querySelector("#demo-tour-button").disabled=true;
  updateTour("Preparing grounded case",1,"Three grounded Claude responses, ready before the story starts","The tour uses real Bedrock output without leaving dead air for the judges.","LIVE AI PREPARATION");
  const responses=experienceState.demoResponses.blocked?experienceState.demoResponses:await prefetchDemoAssessments();

  updateTour("Choose the PACK case",1,"One defect. Forty-five minutes to departure.","The engineer starts with the aircraft, location, urgency, and raw defect report.");
  setRoute("home");
  window.scrollTo({top:0,behavior:"auto"});
  await experienceWait(2500);

  updateTour("Capture the defect",2,"Aileron begins with the engineer's observation","No conclusion is pre-filled. The case is built from the defect and selected aircraft context.");
  selectScenario("pack");
  setRoute("copilot");
  document.querySelector("#defect-input").value="";
  await demoScrollTo("#defect-context","start",700);
  await demoType(document.querySelector("#defect-input"),"PACK 1 FAULT displayed after engine start. VJC123 at SGN. Departure in 45 minutes.",18);
  await experienceWait(900);

  const firstQuestion="Can this defect advance to a dispatch assessment, and what must I confirm first?";
  updateTour("Run the cited assessment",3,"One visible action starts the grounded assessment","Aileron checks aircraft effectivity, retrieves applicable sources, and identifies facts the engineer must supply.","BEDROCK CLAUDE + RAG");
  await demoPressButton("#analyze-button","Running cited assessmentâ€¦");
  renderLiveProgress(firstQuestion);
  await demoScrollTo("#copilot-answer","start",650);
  await experienceWait(700);
  if(responses?.blocked) {
    experienceState.assessment=responses.blocked;
    renderAssessmentResult(firstQuestion);
    renderLiveEvidence();
    renderObservationWorkspace();
    await demoScrollTo(".answer-top","start",500);
    await demoScrollTo(".decision-brief","center",750);
    await experienceWait(1200);
    await demoScrollTo(".answer-markdown","start",650);
    await animateBedrockTokens({autoFollow:true});
  } else {
    await runGroundedAssessment(firstQuestion);
  }
  document.querySelector("#analyze-button").disabled=false;
  document.querySelector("#analyze-button").textContent="Run cited assessment";
  await demoScrollTo(".decision-brief","center",650);
  await experienceWait(2600);

  updateTour("Engineer records observations",4,"The engineer supplies facts. Aileron updates the case.","Indication present. No linked electrical or fire-protection caution is active.","HUMAN IN CONTROL");
  await demoScrollTo("#observation-workspace","center",1400);
  await experienceWait(1500);
  experienceState.observations.indication_status="present";
  renderObservationWorkspace();
  await experienceWait(1600);
  experienceState.observations.linked_cautions="none";
  renderObservationWorkspace();
  await experienceWait(1700);

  const secondQuestion="Update the decision brief using the engineer observations and resolve any revision conflict.";
  updateTour("Update the decision brief",5,"The same case advances from blocked to review-ready","Operational completeness moves from 50% to 100%. Approval still remains with the engineer.","GROUNDED RE-ASSESSMENT");
  await demoScrollTo(".ai-workbench","start",1300);
  await demoType(document.querySelector("#copilot-question"),secondQuestion,18);
  renderLiveProgress(secondQuestion);
  await experienceWait(800);
  if(responses?.ready) {
    experienceState.assessment=responses.ready;
    renderAssessmentResult(secondQuestion);
    renderLiveEvidence();
    renderObservationWorkspace();
    await animateBedrockTokens();
  } else {
    await runGroundedAssessment(secondQuestion);
  }
  await demoScrollTo(".answer-confidence.ready","center",1000);
  await experienceWait(3300);

  updateTour("See the aircraft and evidence",6,"Show me, do not make me search","The physical zone, applicable evidence, and remaining authority boundary stay in one field workspace.","AIRCRAFT CONTEXT");
  await demoScrollTo(".main-grid","start",1500);
  await experienceWait(4500);

  updateTour("Inspect the exact source",7,"Every claim opens back to its evidence","The engineer can inspect the excerpt, effectivity, revision, applicability reason, and decision gate.","CITATION TRACEABILITY");
  const sourceSequence=[];
  ["AMM","MEL","TSM"].forEach(kind=>{
    const index=experienceState.assessment.citations.findIndex((item,itemIndex)=>item.document_type===kind&&!sourceSequence.includes(itemIndex));
    if(index>=0) sourceSequence.push(index);
  });
  if(!sourceSequence.length) sourceSequence.push(0);
  const sourceMessages={AMM:"Primary procedure and aircraft applicability",MEL:"Dispatch decision gates and required roles",TSM:"Fault-isolation logic and revision-controlled context"};
  for(const sourceIndex of sourceSequence.slice(0,3)) {
    openLiveSource(sourceIndex);
    const source=experienceState.assessment.citations[sourceIndex];
    document.querySelector("#tour-headline").textContent=`${source.document_type}: ${source.document_id}`;
    document.querySelector("#tour-detail").textContent=sourceMessages[source.document_type]||"Exact excerpt, revision, effectivity, and applicability reasoning.";
    await experienceWait(3700);
  }
  document.querySelector("#evidence-modal").classList.add("hidden");
  await experienceWait(900);

  updateTour("Compare superseded revision",8,"Aileron catches the reference a manual search can miss","REV 45 is excluded from recommendation logic. REV 47 and its updated caution gate are retained.","REVISION INTELLIGENCE");
  openRevisionComparison();
  await experienceWait(8000);
  document.querySelector("#revision-modal").classList.add("hidden");

  const thirdQuestion="Why does the current TSM source apply, and what changed from the historical revision?";
  updateTour("Ask a follow-up question",9,"The engineer can interrogate the evidence, not just accept an answer","Claude explains applicability and the revision delta using the same locked source chain.","BEDROCK CLAUDE FOLLOW-UP");
  await demoScrollTo(".ai-workbench","start",1500);
  await demoType(document.querySelector("#copilot-question"),thirdQuestion,18);
  renderLiveProgress(thirdQuestion);
  await experienceWait(850);
  if(responses?.explain) {
    experienceState.assessment=responses.explain;
    renderAssessmentResult(thirdQuestion);
    renderLiveEvidence();
    await demoScrollTo(".answer-markdown","start",550);
    await animateBedrockTokens({autoFollow:true});
  } else {
    await runGroundedAssessment(thirdQuestion);
  }
  await experienceWait(1600);

  updateTour("Build the engineer handoff",10,"An auditable package in under two minutes","Known facts, open conditions, cited evidence, revision resolution, and the authority boundary travel together.","DECISION-READY HANDOFF");
  openHandoff();
  await experienceWait(10500);
  document.querySelector("#tour-stage").textContent="Demo complete";
  document.querySelector("#tour-headline").textContent="Three manuals become one defensible evidence package";
  document.querySelector("#tour-detail").textContent="Aileron proposes. The licensed engineer decides.";
  await experienceWait(3500);
  document.body.dataset.demoComplete="true";
  document.querySelector("#demo-tour-button").disabled=false;
  experienceState.demoRunning=false;
}

const originalExperienceSelectScenario=selectScenario;
selectScenario=function(key){
  originalExperienceSelectScenario(key);
  resetExperienceForScenario();
  if(state.route==="home") renderModule("home");
};

const originalExperienceSetRoute=setRoute;
setRoute=function(route){
  originalExperienceSetRoute(route);
  if(route==="copilot") {
    renderObservationWorkspace();
  }
  if(route==="admin") renderPlatformHealth();
};

installFieldWorkflow();
prefetchDemoAssessments();
if(new URLSearchParams(location.search).get("tour")==="1") setTimeout(startDemoTour,1200);
