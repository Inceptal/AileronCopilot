from aileron.config import get_settings
from aileron.database import initialize_database


if __name__ == "__main__":
    initialize_database(get_settings())
    print("Initialized pgvector schema")
