# Student Store

A small student stationery storefront with a React/TypeScript frontend and a Python standard-library API backed by SQLite. Orders are mock orders and no payment is collected.

## Requirements

- Python 3.10 or newer
- Node.js 18 or newer and npm

## Run locally

1. Start the API from the project root:

   ```powershell
   python backend/server.py
   ```

   It creates `backend/store.db` on first run and listens on `http://localhost:8000`.
2. In another terminal, start the frontend:

   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

3. Open the local URL printed by Vite. Sign in with any name and a valid email. This is a demo login and does not authenticate against an external service.

## Tests

Run backend business-logic and API tests from the project root:

```powershell
python -m unittest discover -s backend/tests -v
```

## Notes

Products and confirmed mock orders are persisted in SQLite. The API seeds a starter catalog only when the product table is empty. The frontend uses the API at `http://localhost:8000`.
