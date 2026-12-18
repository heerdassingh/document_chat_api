# Document Chat API

Spring Boot API and React.js UI for username/password JWT authentication and document question answering. In real mode, LangChain4j creates OpenAI embeddings and retrieves relevant chunks from Qdrant; in local mock mode (automatic when `OPENAI_API_KEY` is unset), it uses an in-memory vector store and deterministic local mock embeddings/chat so you can run the full stack without external keys or Docker.

## Source layout

- `src/main/java/com/example/documentchat/auth/`: sign-up/sign-in controller, service, DTOs, JWT service, and bearer-token filter.
- `src/main/java/com/example/documentchat/user/`: JPA user entity and repository.
- `src/main/java/com/example/documentchat/document/`: upload/chat controller, RAG service, and DTOs.
- `src/main/java/com/example/documentchat/config/`: Spring Security (with CORS), LangChain4j/Qdrant configuration (`AiConfig`), and local mock mode (`LocalMockAi`).
- `src/main/resources/application.yml`: local database, JWT, upload, model, Qdrant, and logging settings (`logs/application.log`).
- `frontend/`: React.js + Vite UI for Sign In, Sign Up, JWT Token Service inspector, Document Upload, and Document Chat.

## Endpoints

| Method | Path | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/signup` | Public | Create an account and return a JWT |
| POST | `/api/auth/signin` | Public | Sign in and return a JWT |
| POST | `/api/documents/upload` | Bearer JWT | Upload TXT, MD, PDF, or DOCX (max 20 MB) |
| POST | `/api/documents/chat` | Bearer JWT | Ask a question about one uploaded document |

The flow is `client -> sign up/sign in -> JWT -> upload document -> chat with document`. Each indexed chunk stores the user and document IDs as metadata; search filters by both values.

## Step-by-step startup (Backend + Frontend)

### Prerequisites

- **Backend**: Java 17 or newer, Maven
- **Frontend**: Node.js 18+ and npm
- **Optional (only for real OpenAI + Qdrant mode)**: Docker Desktop (or Docker Engine) and an `OPENAI_API_KEY`

### Step 1: Start the Backend (`http://localhost:8080`)

Choose either **Option A (Local Mock Mode)** or **Option B (OpenAI + Qdrant Mode)**.

#### Option A: Local Mock Mode (no OpenAI key or Docker required)

By default, `app.ai.mock` is `auto`, which automatically enables local mock embeddings, in-memory vector storage, and local mock chat when `OPENAI_API_KEY` is not set.

From the repository root:

```bash
mvn spring-boot:run
```

*(If running offline with already-cached dependencies, you can run `mvn -o spring-boot:run`.)*

#### Option B: Real OpenAI + Qdrant Mode

1. Start Docker Desktop, then start Qdrant from the repository root:

   ```bash
   docker compose up -d
   ```

2. Export your OpenAI API key and a strong JWT secret (at least 32 UTF-8 bytes):

   ```bash
   export OPENAI_API_KEY='your-openai-api-key'
   export JWT_SECRET='replace-with-a-random-secret-of-at-least-32-bytes'
   ```

3. Start the backend:

   ```bash
   mvn spring-boot:run
   ```

The backend API listens at `http://localhost:8080` and writes all application logs to `logs/application.log`. User records are kept in local H2 storage under `./data`. In Qdrant mode, the app creates the `document_chunks` collection on startup with cosine distance and 1536 vector dimensions matching `text-embedding-3-small`. If you change the embedding model, set `QDRANT_VECTOR_SIZE` to match its output dimensions and use a new/empty collection. For production, replace H2 with a managed relational database and use a secret manager for keys.

### Step 2: Start the React Frontend (`http://localhost:5173`)

Open a **second terminal** in the repository root while the backend is running:

1. Move into the `frontend` folder:

   ```bash
   cd frontend
   ```

2. Install dependencies (first time only):

   ```bash
   npm install
   ```

3. Start the Vite development server:

   ```bash
   npm run dev
   ```

4. Open `http://localhost:5173` in your browser. Vite proxies `/api/*` requests to `http://localhost:8080`, and Spring Security also allows CORS from `http://localhost:5173` and `http://localhost:3000`.

To create a production frontend bundle instead:

```bash
cd frontend
npm run build
```

## JWT lifetime

JWTs expire after 1800 seconds (30 minutes) by default. Change the duration in seconds before starting the backend:

```bash
export JWT_EXPIRATION_SECONDS=3600
```

Changing this setting applies to newly issued tokens. Existing tokens retain their original expiry. Never use the development JWT secret in a deployed environment.

## cURL examples

### Terminal workflow (chained variables)

```bash
BASE_URL="http://localhost:8080"
```

#### 1. Sign up

`username` is required (max 80 characters); `password` must be 8–128 characters.

```bash
curl -i -X POST "$BASE_URL/api/auth/signup" \
  -H 'Content-Type: application/json' \
  -d '{"username":"alice","password":"correct-horse-battery"}'
```

#### 2. Sign in and save JWT token

```bash
TOKEN=$(curl -sS -X POST "$BASE_URL/api/auth/signin" \
  -H 'Content-Type: application/json' \
  -d '{"username":"alice","password":"correct-horse-battery"}' \
  | python3 -c "import sys, json; print(json.load(sys.stdin)['token'])")
```

*(If you use `jq`, you can replace the Python pipe with `| jq -r '.token'`.)*

#### 3. Upload a document (TXT, MD, PDF, or DOCX, max 20 MB)

```bash
DOC_ID=$(curl -sS -X POST "$BASE_URL/api/documents/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F 'file=@./README.md' \
  | python3 -c "import sys, json; print(json.load(sys.stdin)['documentId'])")
```

Other file examples:

```bash
# PDF
curl -i -X POST "$BASE_URL/api/documents/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F 'file=@./document.pdf'

# DOCX
curl -i -X POST "$BASE_URL/api/documents/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F 'file=@./document.docx'
```

#### 4. Ask a question about the uploaded document

```bash
curl -i -X POST "$BASE_URL/api/documents/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d "{\"documentId\":\"$DOC_ID\",\"question\":\"What is this document about?\"}"
```

#### 5. Validation and error-case cURLs

```bash
# 409 Conflict: duplicate username on signup
curl -i -X POST "$BASE_URL/api/auth/signup" \
  -H 'Content-Type: application/json' \
  -d '{"username":"alice","password":"correct-horse-battery"}'

# 400 Bad Request: password shorter than 8 characters
curl -i -X POST "$BASE_URL/api/auth/signup" \
  -H 'Content-Type: application/json' \
  -d '{"username":"bob","password":"short"}'

# 401 Unauthorized: invalid credentials
curl -i -X POST "$BASE_URL/api/auth/signin" \
  -H 'Content-Type: application/json' \
  -d '{"username":"alice","password":"wrong-password"}'

# 403 Forbidden: missing or invalid Bearer JWT
curl -i -X POST "$BASE_URL/api/documents/chat" \
  -H 'Content-Type: application/json' \
  -d '{"documentId":"any-id","question":"What is this about?"}'

# 415 Unsupported Media Type: unsupported file format
curl -i -X POST "$BASE_URL/api/documents/upload" \
  -H "Authorization: Bearer $TOKEN" \
  -F 'file=@./pom.xml'

# 404 Not Found: unknown documentId or another account's document
curl -i -X POST "$BASE_URL/api/documents/chat" \
  -H "Authorization: Bearer $TOKEN" \
  -H 'Content-Type: application/json' \
  -d '{"documentId":"00000000-0000-0000-0000-000000000000","question":"Hello?"}'
```

### Postman-importable cURLs (Import -> Paste Raw Text)

Paste any block below into Postman via **Import -> Paste Raw Text**:

```bash
# 1. Sign up
curl --location 'http://localhost:8080/api/auth/signup' \
--header 'Content-Type: application/json' \
--data '{
  "username": "alice",
  "password": "correct-horse-battery"
}'
```

```bash
# 2. Sign in
curl --location 'http://localhost:8080/api/auth/signin' \
--header 'Content-Type: application/json' \
--data '{
  "username": "alice",
  "password": "correct-horse-battery"
}'
```

```bash
# 3. Upload document (replace PASTE_JWT_TOKEN and select file in Body -> form-data)
curl --location 'http://localhost:8080/api/documents/upload' \
--header 'Authorization: Bearer PASTE_JWT_TOKEN' \
--form 'file=@"/path/to/your/document.pdf"'
```

```bash
# 4. Chat with document (replace PASTE_JWT_TOKEN and PASTE_DOCUMENT_ID)
curl --location 'http://localhost:8080/api/documents/chat' \
--header 'Authorization: Bearer PASTE_JWT_TOKEN' \
--header 'Content-Type: application/json' \
--data '{
  "documentId": "PASTE_DOCUMENT_ID",
  "question": "What is this document about?"
}'
```

## Postman collection

Import [`postman/Document Chat API.postman_collection.json`](postman/Document%20Chat%20API.postman_collection.json). Set the `baseUrl` collection variable (default `http://localhost:8080`). Sign-up/sign-in scripts save the bearer token automatically. Upload stores `documentId`; the chat request uses it.

## Configuration

| Environment variable | Default | Description |
|---|---|---|
| `SERVER_PORT` | `8080` | Backend HTTP port |
| `OPENAI_API_KEY` | empty | OpenAI key (required when `APP_AI_MOCK=false`, or to leave `auto` mock mode) |
| `APP_AI_MOCK` | `auto` | `auto` (mock if `OPENAI_API_KEY` is blank), `true` (always mock), or `false` (require OpenAI + Qdrant) |
| `JWT_SECRET` | development-only value | HMAC signing key; minimum 32 bytes |
| `JWT_EXPIRATION_SECONDS` | `1800` | Configurable token lifetime |
| `OPENAI_CHAT_MODEL` | `gpt-4o-mini` | Chat model |
| `OPENAI_EMBEDDING_MODEL` | `text-embedding-3-small` | Embedding model |
| `QDRANT_HOST` | `localhost` | Qdrant host |
| `QDRANT_GRPC_PORT` | `6334` | Qdrant gRPC port |
| `QDRANT_USE_TLS` | `false` | Enable TLS for Qdrant Cloud |
| `QDRANT_COLLECTION` | `document_chunks` | Vector collection |
| `QDRANT_VECTOR_SIZE` | `1536` | Embedding vector dimensions |
| `QDRANT_API_KEY` | empty | Optional Qdrant API key |
