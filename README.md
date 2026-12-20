# FogSafe — Winter Morning Visibility & Commute Planner

Built from scratch on **December 20, 2026** for **WeMakeDevs Winter Hacks (Event 03 · Bharat Builds Tour × AWS Builder Center)**.

- **Live AWS Amplify App (`ap-south-1`):** https://main.d23pp6mlxvmo80.amplifyapp.com/
- **AWS Lambda Function URL (`ap-south-1`):** https://yofshdh5fupacoqw24yqtirlge0vvctn.lambda-url.ap-south-1.on.aws/

**Who it's for:** Students, commuters, and families across North & urban India navigating dense winter fog, low visibility, and poor morning air quality (PM2.5).

## Architecture (AWS Serverless)

```mermaid
flowchart LR
  User["Commuter Browser (AWS Amplify / S3)"] --> APIGW["Amazon API Gateway (HTTP API)"]
  APIGW --> Lambda["AWS Lambda (Python 3.12)"]
  Lambda --> OpenMeteo["Open-Meteo Weather + Air Quality API"]
  Lambda --> DDB["Amazon DynamoDB (fogsafe-commute-alerts)"]
```

- **Backend:** [`backend/lambda_function.py`](backend/lambda_function.py) — zero-dependency Python 3.12 AWS Lambda handler computing Fog Risk Score (0–100), visibility bands (`CLEAR` → `DENSE FOG`), PM2.5 air band, commute advice, and lowest-risk 12-hour departure window.
- **Infrastructure as Code:** [`template.yaml`](template.yaml) — **AWS SAM** template defining `FogSafeApi` (HTTP API), `FogSafeFunction` (Lambda), and `FogSafeAlertsTable` (DynamoDB `PAY_PER_REQUEST`).
- **Frontend:** [`frontend/`](frontend/) — zero-build responsive HTML/CSS/JS dashboard with an actionable commute decision banner, commuter profiles (car, two-wheeler, school bus, walking/sensitive), English/Hindi advice toggle, quick city presets, accessible 12-hour risk timeline, local community visibility reporting, one-click WhatsApp morning briefing copy, and DynamoDB alert saving.
- **Tests:** [`tests/test_lambda.py`](tests/test_lambda.py) — unit tests covering fog risk classification, departure window optimizer, CORS, DynamoDB/local alert roundtrip, and stubbed Open-Meteo handler responses.

## Run Locally (30 Seconds)

```powershell
# Run unit tests
python -m pytest tests/test_lambda.py -v

# Start frontend locally
python -m http.server 8080 --directory frontend
```

Open `http://localhost:8080` in your browser.

## Deploy to AWS in 3 Minutes (No Docker Required)

### Option 1 — AWS Console (Fastest Click-by-Click)
1. **Lambda:** Open **AWS Console → Lambda → Create function** → *Author from scratch* → name `fogsafe-api`, runtime **Python 3.12**.
   - Paste [`backend/lambda_function.py`](backend/lambda_function.py) into `lambda_function.py` and click **Deploy**.
   - Under **Configuration → Function URL → Create function URL**, choose Auth type **NONE** and enable **CORS** (`*`). Copy the Function URL.
2. **DynamoDB (Optional for cloud alert persistence):** Create table `fogsafe-commute-alerts` with partition key `alert_id` (String), attach `AmazonDynamoDBFullAccess` (or scoped CRUD policy) to the Lambda role, and add Lambda env var `ALERTS_TABLE=fogsafe-commute-alerts`.
3. **Frontend (AWS Amplify):** Open **AWS Amplify → Deploy an app → GitHub**, select `fogsafe-aws-winter`, set publish directory to `frontend`, and deploy. Open the live URL, expand **AWS Backend Endpoint Settings**, and paste your Lambda Function URL!

### Option 2 — AWS SAM CLI
```bash
sam build
sam deploy --guided
```

## 3-Minute Demo Video Script
1. **0:00–0:40** — Winter fog problem in Indian cities + live FogSafe dashboard showing **Delhi / Lucknow / Chandigarh** live visibility & PM2.5.
2. **0:40–1:30** — Click **Recommended Departure Window** + **Copy WhatsApp Briefing**, and save a morning commute alert.
3. **1:30–2:30** — Show **AWS Lambda + `template.yaml` (AWS SAM) + DynamoDB** table/code in AWS Console or repo.
4. **2:30–2:55** — Run `pytest tests/test_lambda.py -v` and show passing tests + public GitHub repo.

## AI Tools Disclosure
- **Google Antigravity** — used to scaffold the fresh Winter Hacks repository, Lambda handler, SAM template, frontend UI, and unit tests.

## License
[MIT License](LICENSE)
