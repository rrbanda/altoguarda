apiVersion: v1
kind: Service
metadata:
  name: __INSTANCE__-dashboard
  namespace: __NAMESPACE__
  labels:
    app: __INSTANCE__
spec:
  type: ClusterIP
  selector:
    app: __INSTANCE__
  ports:
    - name: dashboard
      port: 9119
      protocol: TCP
      targetPort: 9119
    - name: api
      port: 8642
      protocol: TCP
      targetPort: 8642
