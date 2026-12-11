# BeeTree Test Suite

Tests run via [Vitest](https://vitest.dev). Run with:

```bash
npm test          # run once
npm run test:watch # watch mode
npm run test:coverage  # with coverage
```

## Test Structure

```
src/lib/__tests__/       — frontend unit tests (pure functions, hooks)
server/__tests__/        — server unit tests (db, migrations, COW versioning)
```

## Writing Tests

Server DB tests share the app's own `server/db.ts` module, which is pointed at a
per-worker throwaway file under the OS temp dir by `server/__tests__/setup-test-db.ts`
(registered as a vitest setupFile). Each worker wipes and recreates that file, so the
real migration chain runs on every test run and the beekeeper's live database is
never touched:

```typescript
import { db } from '../db.js';  // already redirected to the throwaway file
```

In-memory `new Database(':memory:')` is only appropriate for standalone tests
that mirror a schema inline; prefer importing the real `db` and testing against
the real migrated schema.

Frontend tests for hooks/components should use `@testing-library/react` with the Vitest jsdom environment.