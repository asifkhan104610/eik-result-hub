FROM node:20-slim
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
# the Space runs as user 1000, which must be able to refresh the stored gazettes
RUN chown -R 1000:1000 /app/data
ENV PORT=7860
EXPOSE 7860
CMD ["node", "server.js"]
