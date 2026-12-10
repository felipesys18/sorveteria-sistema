FROM nginx:alpine

WORKDIR /usr/share/nginx/html

COPY ["Interface grafica/Telas/.", "/usr/share/nginx/html/"]

COPY nginx/default.conf /etc/nginx/conf.d/default.conf

EXPOSE 80
