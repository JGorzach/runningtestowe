# RUNNING-AppToFindYOUREvents

aby scraper działał należy stworzyć plik .env na podstawie pliku envkalka.txt i uzupelnic o odpowiednie dane 

## Uruchomienie frontendu (wymagany Node.js)

1. Przejdź do katalogu /frontend (w terminalu vsc):
  
- cd frontend
- npm install
- npm run dev

2. bez Node.js zainstaluj go pierw (powershell):

- winget install OpenJS.NodeJS.LTS
- Set-ExecutionPolicy -ExecutionPolicy RemoteSigned -Scope CurrentUser
- Uruchom ponownie VS Code i wykonaj kroki z punktu 1

## Uruchomienie backendu kont (wymagany Python 3.10+)

Backend obsługuje rejestrację, logowanie i zapisane wydarzenia. Bez niego strona działa, ale bez kont.

1. W osobnym terminalu:

- cd backend
- python -m venv .venv
- .venv\Scripts\activate   (Windows; na Linux/macOS: source .venv/bin/activate)
- pip install -r requirements.txt
- uvicorn app:app --reload --port 8000

2. Frontend (`npm run dev`) przekazuje zapytania `/api` do `http://localhost:8000`.

Konta zapisują się w `backend/users.db` (nie trafia do repozytorium). Na serwerze z HTTPS ustaw zmienną `COOKIE_SECURE=1`.
