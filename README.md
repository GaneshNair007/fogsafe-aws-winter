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

- **Backend:** [`backend/lambda_function.py`](backend/lambda_function.py) — zero-dependency Python 3.12 AWS Lambda handler fetching live Open-Meteo Weather (visibility + WMO fog codes `45`/`48`), Air Quality (`pm2_5`, `us_aqi`), and Geocoding data. Supports route-based corridor sampling (`/api/route`), bilingual Amazon Bedrock commute advice (`/api/advisor`), community road reports (`/api/reports`), proactive SNS/EventBridge alerts (`/api/alerts`), and local memory fallbacks.
- **Deploy Package:** [`fogsafe-lambda.zip`](fogsafe-lambda.zip) — ready-to-upload zip for AWS Lambda Console (**Upload from → .zip file**).
- **Infrastructure as Code:** [`template.yaml`](template.yaml) — **AWS SAM** template defining `FogSafeApi` (HTTP API), `FogSafeFunction` (Lambda), `FogSafeAlertsTable` (DynamoDB `PAY_PER_REQUEST`), `FogSafeAlertsTopic` (SNS), `MorningMonitorSchedule` (EventBridge hourly rule), and `bedrock:InvokeModel` permission.
- **Frontend:** [`frontend/`](frontend/) — zero-build editorial weather dispatch UI (no decorative gimmicks or card soup) featuring a clear commuter decision banner, all 5 commuter profiles (`Car`, `Two-wheeler`, `School bus`, `Elderly / walking`, `Pollution-sensitive`), English/Hindi advice toggle, transit-style route corridor diagram, accessible 12-hour risk timeline, local/synced community road reports blended into the live risk index, one-click WhatsApp briefing copy, and SNS alert scheduling.
- **Tests:** [`tests/test_lambda.py`](tests/test_lambda.py) — 10 unit tests covering fog risk classification, departure window optimizer, route corridor sampling, bilingual advisor fallback, community reports, EventBridge scheduled events, and CORS.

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
