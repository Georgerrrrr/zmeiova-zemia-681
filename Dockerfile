# Сървър на 681: Земя на змейове.
#   docker build -t zmeiova-zemia .
#   docker run -d --name zmeiova -p 8080:8080 -v zmeiova-save:/app/save --restart unless-stopped zmeiova-zemia
FROM node:22-alpine
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY client ./client
COPY server ./server
COPY shared ./shared
RUN mkdir -p save && chown node:node save
USER node
VOLUME /app/save
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s CMD wget -qO /dev/null http://127.0.0.1:8080/ || exit 1
# node е PID 1 и получава SIGTERM направо, за да запише света при спиране
CMD ["node", "server/index.js"]
