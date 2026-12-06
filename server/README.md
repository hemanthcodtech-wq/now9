# NOW 9 Backend API (`server/`)

Production Node.js + Express + MongoDB + Socket.IO + AWS S3 backend for the NOW 9 platform.

## Setup

```bash
cd server
cp .env.example .env
npm install
npm run db:indexes
npm run seed
npm run create:admin
npm run dev
```

## Scripts

- `npm run dev` — Start development server with Nodemon
- `npm start` — Start production server
- `npm run seed` — Idempotent platform initialization (settings, categories, default governance pulse, initial roster)
- `npm run create:admin` — Interactive CLI to create or promote a `SUPER_ADMIN`
- `npm run db:indexes` — Synchronize Mongoose schema indexes
- `npm test` — Run Jest + Supertest unit and integration test suites against isolated `mongodb-memory-server`

## API Documentation

- Interactive Swagger UI: `http://localhost:5000/api-docs`
- OpenAPI JSON: `http://localhost:5000/api-docs.json`
- Postman Collection: `src/docs/NOW9_Postman_Collection.json`
