# Altoguarda web app

The desk, the API, and the broker adapter. Product documentation is the repository [README](../README.md) and the [product manual](../docs/manual/README.md).

From this directory:

```bash
npm install
npm run dev
```

The dev server listens on [http://localhost:3456](http://localhost:3456). Environment comes from `.env.local`, copied from `../.env.example`. Postgres and Redis come from `../compose.yml`.

Schema push, from this directory, needs `DATABASE_URL` in the environment:

```bash
export DATABASE_URL=postgresql://altoguarda:altoguarda_dev@localhost:5432/altoguarda
npx drizzle-kit push
```

That URL is the local Compose database. It is not a cluster credential.
