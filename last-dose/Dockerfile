FROM node:22-slim
WORKDIR /app
COPY . .
ENV HOST=0.0.0.0 PORT=8080 TRUST_PROXY=1
CMD ["node", "server.js"]
