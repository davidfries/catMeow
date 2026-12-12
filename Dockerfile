FROM nginx@sha256:62223d644fa234c3a1cc785ee14242ec47a77364226f1c811d2f669f96dc2ac8
COPY nginx.conf /etc/nginx/nginx.conf
COPY dist/client /usr/share/nginx/html
RUN nginx -t
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
