FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080
COPY dist ./dist
EXPOSE 8080
CMD ["node", "dist/server.mjs"]
