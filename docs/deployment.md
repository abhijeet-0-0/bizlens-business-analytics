# Deployment

The repository owner needs authenticated GitHub, Railway and Vercel accounts. Verify plan terms, included credits and billing in each provider before creating cloud resources. Local workspaces can run without a hosted deployment. Market research requires outbound HTTPS access to FRED and Wikimedia.

## 1. GitHub

1. On GitHub, create a repository named `bizlens-business-analytics`. Choose its visibility. For a new remote, leave the README, license and gitignore options unchecked.
2. Extract the project, open a terminal in its root and run the following. Replace `YOUR_GITHUB_USERNAME` with your account name.

```sh
git init
git add .
git commit -m "Initial commit: BizLens full-stack application"
git branch -M main
git remote add origin https://github.com/YOUR_GITHUB_USERNAME/bizlens-business-analytics.git
git push -u origin main
```

If the destination already has commits, clone it first and add the project files on a branch from the existing default branch. Resolve overlapping files deliberately, review the staged changes, and open a pull request. The Actions tab reports dependency installation, lint, MySQL setup, tests and build results.

## 2. Railway API and MySQL

1. Create a Railway project. Add a MySQL database, then add a service from the GitHub repository in the same project. Keep the service root at the repository root. Grant Railway access to this repository through its GitHub integration.
2. In the API service's Variables, add the entries below. Replace the `MySQL` part of the reference if you renamed the database service. The reference must resolve to the private database address from the API service.
3. Set `APP_ORIGIN` to the full project origin planned for Vercel, for example your assigned project origin on `vercel.app`, with no trailing slash. You can update and redeploy after Vercel assigns the actual name.
4. The checked-in `railway.toml` starts Node with `npm start`, runs `npm run db:init` before each deployment, and checks `/api/health`. The migration needs permission to create the schema objects. For a separately managed database, give the deployed app a restricted runtime account after initialization and perform schema changes with an authorized deployment identity.
5. In the API service's Networking tab, generate its HTTPS domain. Visit `/api/health` on that domain. It should report `{"data":{"status":"ok","database":"connected"}}`. Swagger UI is at `/docs/` and the OpenAPI document at `/openapi.json`.

| Railway API variable | Value                                                                                                                       |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`           | `production`                                                                                                                |
| `DATABASE_URL`       | Railway reference to `MySQL.MYSQL_URL`, for example `${{MySQL.MYSQL_URL}}`                                                  |
| `JWT_SECRET`         | A new random secret of at least 32 characters. Generate one with the command below.                                         |
| `APP_ORIGIN`         | The exact frontend HTTPS origin, including scheme                                                                           |
| `TRUST_PROXY`        | `1` for a single Railway ingress directly in front of the API. Validate proxy IP behavior if your routing topology changes. |
| `PORT`               | Use Railway's assigned port. Set it only if the service configuration requires an explicit one.                             |

```sh
node -e "console.log(require('node:crypto').randomBytes(40).toString('hex'))"
```

For a remote database that supports TLS with a certificate for its host, set `DB_SSL_CA` to its trusted PEM CA. It works with `DATABASE_URL` or the individual `DB_*` settings. If your Railway MySQL template uses the default caching SHA-2 authentication without verified TLS, prefer `DB_SERVER_PUBLIC_KEY` using the database server's RSA public key obtained through its authenticated administration interface. For a private Railway network you control, you can opt in to retrieving that key on connect with `DB_ALLOW_PUBLIC_KEY_RETRIEVAL=true`. This setting trusts the private network path and should stay off for public endpoints. Use a dedicated database and keep credentials on the backend.

## 3. Vercel frontend

1. Replace `https://replace-with-railway-api.example` in the root `vercel.json` with the Railway API origin. Keep `/api/:path*` on both sides. Commit and push this change.
2. In Vercel, import the repository as a project. Keep the project root at the repository root. The configuration installs the npm workspaces, builds the Vite frontend and serves `frontend/dist`.
3. Set `VITE_API_BASE_URL=/api` or leave it unset. The API rewrite keeps the browser's requests same-origin so that its session cookie works through the frontend domain. The remaining rewrites support direct navigation to React Router pages.
4. Deploy. Check Railway's `APP_ORIGIN` against the issued frontend origin and redeploy Railway if it differs. Add a custom domain or preview origin explicitly if you plan to authenticate from it.
5. Verify the Vercel frontend's `/api/health`, open the demo, reload directly at `/app/simulator`, verify a new private account and test CSV, Excel and PDF downloads. Run the same HTTPS checks after changing domains.

No hosting resources or repository are provisioned by the project archive. For public use, configure provider-level monitoring, backups and instance-appropriate rate limits. Rate counters in this application are process-local.

## Provider references

- [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
- [Vercel routing and external rewrites](https://vercel.com/docs/routing/rewrites)
- [Railway MySQL guide](https://docs.railway.com/guides/mysql)
- [Railway pre-deploy commands](https://docs.railway.com/deployments/pre-deploy-command)
