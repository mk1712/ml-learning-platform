import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DB_PATH = os.path.join(BASE_DIR, 'db', 'lexical_cosmos.db')
CONTENT_DIR = os.path.join(BASE_DIR, 'content')
SECRET_KEY = os.urandom(24).hex()
EXECUTOR_TIMEOUT = 10
