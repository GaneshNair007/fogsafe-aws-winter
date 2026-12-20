# FogSafe — Pan-India Hyperlocal Fog & Route Intelligence Architecture

This document maps **Phase 1 (Live Serverless Free-Tier Core)** to **Phase 2 (Production-Scale AWS Blueprint)** defined in [`infra/template-scale.yaml`](infra/template-scale.yaml).

```mermaid
flowchart TB
  subgraph EDGE["1. Edge & Delivery"]
    User["Commuter Browser / Mobile PWA"] --> CF["Amazon CloudFront"]
    CF --> Amplify["AWS Amplify Hosting (Editorial Dispatch UI)"]
  end

  subgraph API["2. API & Compute"]
    Amplify --> APIGW["API Gateway HTTP API / Lambda Function URL"]
    APIGW --> CoreLambda["AWS Lambda (Python 3.12 · X-Ray Active)"]
  end

  subgraph DATA["3. Data Lake & Streaming"]
    EB["EventBridge Schedule (Hourly)"] --> CoreLambda
    CoreLambda --> S3B["S3 Data Lake (Bronze Raw JSON · KMS)"]
    S3B --> Glue["AWS Glue Catalog / Athena Climatology"]
  end

  subgraph AI["4. AI / ML & Multilingual Decision Engine"]
    CoreLambda --> Bedrock["Amazon Bedrock (EN / HI Reasoning)"]
    CoreLambda --> Polly["Amazon Polly (Audio Morning Briefing)"]
    CoreLambda --> Comprehend["Amazon Comprehend (Report Moderation)"]
  end

  subgraph ALERTS["5. Durable Event-Driven Alerting"]
    CoreLambda --> DDB["DynamoDB Single-Table (TTL + Streams)"]
    DDB --> SQS["Amazon SQS FIFO + DLQ"]
    SQS --> SNS["Amazon SNS (Email / SMS Fan-Out)"]
  end

  subgraph OPS["6. Security & Observability"]
    KMS["AWS KMS (CMK Encryption)"] -.-> DDB
    KMS -.-> S3B
    KMS -.-> SQS
    Secrets["AWS Secrets Manager (Optional API Keys)"] -.-> CoreLambda
    CW["CloudWatch Logs & Error Alarms"] -.-> CoreLambda
  end
```

## Phase 1 (Live Now) vs. Phase 2 (Full Scale)

| Layer | Phase 1 — Live in `ap-south-1` | Phase 2 — `infra/template-scale.yaml` | Cost Profile |
| --- | --- | --- | --- |
| **Frontend Hosting** | AWS Amplify (`main.d23pp6mlxvmo80.amplifyapp.com`) | Amplify + CloudFront + WAF | Free tier / pennies |
| **API & Compute** | AWS Lambda (`fogsafe-api`, Function URL, Python 3.12) | HTTP API + Lambda + X-Ray Active Tracing | Free tier |
| **Route Corridor** | Parallel Open-Meteo `ThreadPoolExecutor` sampling | Amazon Location Service + polyline sampling | Free tier (Open-Meteo) |
| **AI & Voice** | Bilingual `/api/advisor` + `/api/audio` SSML | Amazon Bedrock + Polly + Comprehend | Pay-per-request |
| **Persistence & Alerts** | Local memory fallback + SNS/EventBridge hooks | DynamoDB (TTL + Streams) + SQS FIFO + DLQ + SNS | Free tier / pay-per-request |
| **Data Lake** | Live JSON responses | S3 Bronze JSON Lake (KMS + lifecycle) + Glue/Athena | Pennies/month |
| **Observability** | CloudWatch Logs | X-Ray Tracing + CloudWatch Error Alarm | Free tier |

> **Cost Guardrail:** Always-on hourly resources (ElastiCache, OpenSearch Serverless, SageMaker real-time endpoints) are intentionally **excluded** from automatic deployment so a personal AWS account never incurs surprise idle charges.
