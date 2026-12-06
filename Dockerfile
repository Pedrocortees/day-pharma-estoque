FROM node:20-slim
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
ENV DB_PATH=/data/estoque.db
VOLUME /data
EXPOSE 3000
CMD ["npm","start"]
