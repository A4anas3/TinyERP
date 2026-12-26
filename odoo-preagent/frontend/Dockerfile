FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install
COPY . .
ARG VITE_AUTH_URL=http://localhost:8081
ARG VITE_AI_BASE_URL=http://localhost:8000
ENV VITE_AUTH_URL=$VITE_AUTH_URL
ENV VITE_AI_BASE_URL=$VITE_AI_BASE_URL
RUN NODE_OPTIONS=--max-old-space-size=4096 npm run build

FROM node:20-alpine
WORKDIR /app
RUN npm install -g serve
COPY --from=build /app/dist ./dist
EXPOSE 5173
CMD ["serve", "-s", "dist", "-l", "5173"]
