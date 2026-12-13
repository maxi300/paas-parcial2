# Una sola imagen, dos roles: ROLE=api (tienda web que genera eventos) o ROLE=worker (worker-app consumidor)
FROM node:22-alpine
WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY src ./src
COPY public ./public
USER node
ENV ROLE=worker
CMD ["sh", "-c", "exec node src/$ROLE.js"]
