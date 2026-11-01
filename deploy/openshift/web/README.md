# Deploying Altoguarda Web to OpenShift

## Prerequisites

- `oc` CLI logged in to the cluster
- GitHub Container Registry image built (pushed by CI on every merge to main)

## Step 1: Create namespace (if not exists)

```bash
oc new-project altoguarda-paper 2>/dev/null || oc project altoguarda-paper
```

## Step 2: Create image pull secret (for private ghcr.io images)

Create a GitHub PAT with `read:packages` scope, then:

```bash
oc create secret docker-registry ghcr-pull \
  --namespace=altoguarda-paper \
  --docker-server=ghcr.io \
  --docker-username=<github-username> \
  --docker-password=<github-pat> \
  --docker-email=<email>

oc secrets link default ghcr-pull --for=pull --namespace=altoguarda-paper
```

## Step 3: Create app secrets

```bash
oc create secret generic altoguarda-web-secrets \
  --namespace=altoguarda-paper \
  --from-literal=DATABASE_URL='postgresql://...' \
  --from-literal=REDIS_URL='redis://...' \
  --from-literal=SESSION_SECRET='<random-hex>' \
  --from-literal=AUTH_PASSPHRASE_HASH='<bcrypt-hash>' \
  --from-literal=ALPACA_KEY_ID='<key>' \
  --from-literal=ALPACA_SECRET_KEY='<secret>' \
  --from-literal=ALPACA_TRADING_URL='https://paper-api.alpaca.markets/v2' \
  --from-literal=AGENT_API_KEY='<same-as-ALTOGUARDA_API_KEY-in-agent>'
```

## Step 4: Deploy

```bash
oc apply -f deployment.yaml
oc apply -f service.yaml
oc apply -f route.yaml
```

## Step 5: Update agent config

Set in the agent's environment:
```
ALTOGUARDA_API_URL=https://altoguarda-web-altoguarda-paper.apps.ocp.qn6c5.sandbox1388.opentlc.com
ALTOGUARDA_API_KEY=<same-key-as-AGENT_API_KEY>
```

## Rolling update

After CI pushes a new image:
```bash
oc rollout restart deployment/altoguarda-web -n altoguarda-paper
```
