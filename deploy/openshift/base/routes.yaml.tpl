---
apiVersion: route.openshift.io/v1
kind: Route
metadata:
  name: __INSTANCE__
  namespace: __NAMESPACE__
  labels:
    app: __INSTANCE__
spec:
  port:
    targetPort: dashboard
  tls:
    termination: edge
    insecureEdgeTerminationPolicy: Redirect
  to:
    kind: Service
    name: __INSTANCE__-dashboard
---
apiVersion: route.openshift.io/v1
kind: Route
metadata:
  name: __INSTANCE__-api
  namespace: __NAMESPACE__
  labels:
    app: __INSTANCE__
spec:
  port:
    targetPort: api
  tls:
    termination: edge
    insecureEdgeTerminationPolicy: Redirect
  to:
    kind: Service
    name: __INSTANCE__-dashboard
