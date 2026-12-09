# MedTrack — мониторинг приверженности пациентов к лечению (PWA)

Учебный проект на основе [web-task-manager](https://github.com/VakhromeevaKate/web-task-manager). React + TypeScript + Vite + TanStack Query, FastAPI + SQLAlchemy + Pydantic, PostgreSQL, Docker Compose. Сохранены исходная архитектура, универсальные компоненты и CRUD-подход; задачи заменены лекарственными назначениями и отдельными событиями приёма.

## 1. Запуск на Mac

Нужны Docker Desktop, Git и VS Code. Открой папку с `docker-compose.yml` в VS Code, запусти Docker Desktop и в терминале выполни:

```bash
cp .env.example .env
docker compose --profile dev up --build frontend-dev
```

Открой http://localhost:5173. Swagger: http://localhost:8000/docs. В новом терминале (из той же папки) добавь демонстрационные данные:

```bash
docker compose --profile dev exec api python -m app.demo --now "$(date +%Y-%m-%dT%H:%M:%S)"
```

Скрипт добавляет три модельных препарата и историю только в пустую базу. Для остановки `Ctrl+C` или `docker compose --profile dev down`. Не используй `down -v`, если надо сохранить данные.

## 2. Открытие с телефона по Wi-Fi

1. Подключи Mac и телефон к одной доверенной Wi-Fi сети. Только синтетические данные! Авторизации нет.
2. В `.env` измени `FRONTEND_BIND=127.0.0.1` на `FRONTEND_BIND=0.0.0.0`.
3. Перезапусти контейнеры: `docker compose --profile dev down`, затем `docker compose --profile dev up --build frontend-dev`.
4. Узнай IP Mac в «Системные настройки → Wi-Fi → Подробнее → TCP/IP», либо `ipconfig getifaddr en0` (если пусто, проверь имя интерфейса).
5. В браузере телефона открой `http://IP_МАКА:5173`, например `http://192.168.1.15:5173` (пример, замени на свой IP). `localhost` на телефоне означает сам телефон, а не Mac. Если сайт недоступен, проверь брандмауэр Mac, общую сеть и отсутствие изоляции клиентов Wi-Fi.
6. После демонстрации верни `FRONTEND_BIND=127.0.0.1` и перезапусти контейнеры.

На компьютере также можно открыть инструменты разработчика (Chrome → View → Developer → Developer Tools), включить Toggle device toolbar и выбрать ширину 390 px.

## 3. PWA и установка

Манифест `frontend/public/manifest.webmanifest`, PNG-иконки, `display: standalone`, `theme-color` и `viewport-fit=cover` настроены. Service Worker регистрируется только в production и в безопасном контексте. В dev по обычному HTTP в локальной сети работает мобильный сайт, но не гарантируется установка полноценной PWA.

Production: останови dev, затем `docker compose --profile prod up --build frontend`. Локально открой http://localhost (localhost считается безопасным контекстом). Для установки на реальном телефоне нужен доверенный HTTPS-адрес, ведущий к production-фронтенду (отдельный HTTPS reverse proxy или хостинг; в этом учебном комплекте TLS/публичный сервер не настроены). На iPhone — Safari → Поделиться → На экран «Домой»; на Android — меню Chrome → Установить приложение / Добавить на главный экран, если доступно. Названия пунктов могут различаться.

Service Worker показывает статическую страницу при отсутствии сети; он не кэширует API или личные данные и не поддерживает автономные отметки. Push-уведомления не реализованы. Не публикуй однопользовательскую версию в интернете с реальными данными: нужны авторизация, HTTPS и разграничение доступа.

## 4. Сценарий проверки

- «Сегодня»: отметь приём, проверь изменение статуса; просроченный приём можно отметить как пропуск.
- «Препараты»: добавь новое модельное назначение (название, дозировка, даты, одно или несколько времён); проверь расписание. Изменить и удалить можно назначение без отмеченных приёмов; после отметки сервер возвращает 409, сохраняя историю.
- «История»: выбери дату.
- «Аналитика»: переключи 7/30 дней, проверь статистику. Данные не означают клиническую оценку приверженности.
- Убедись, что на ширине 320–430 px нет горизонтальной прокрутки всей страницы, нижняя навигация доступна, форма прокручивается, а на ПК остаётся боковое меню.

## 5. Устройство кода и методы

| Файл | Роль |
|---|---|
| `backend/app/models.py` | Medication, Intake — таблицы и связь 1:N |
| `backend/app/schemas.py` | Валидация Pydantic |
| `backend/app/main.py` | CRUD, generate_schedule(), summarize(), история, аналитика |
| `backend/app/database.py` | Сессии SQLAlchemy и подключение к БД |
| `frontend/src/pages/MedTrack/index.tsx` | Четыре экрана, формы, useState, useQuery, useMutation |
| `frontend/src/pages/MedTrack/index.module.css` | Адаптивная вёрстка, CSS Grid/Flexbox, media queries |
| `frontend/src/components/Modal/` | Переиспользованное модальное окно, на телефоне нижняя панель |
| `frontend/src/api/medications.ts` | Fetch API, REST-запросы |
| `frontend/public/manifest.webmanifest` | Метаданные устанавливаемого приложения |
| `frontend/public/sw.js` | Статическая офлайн-страница; не кэширует API |
| `frontend/src/main.tsx` | Регистрация Service Worker в production |
| `docker-compose.yml` | Контейнеры и опциональный LAN-доступ |

REST: GET/POST `/medications`, PUT/DELETE `/medications/{id}`, GET `/intakes`, PATCH `/intakes/{id}`, GET `/analytics`. `generate_schedule()` формирует записи на каждый день курса и каждый заданный час. `summarize()` делит число отметок «Принято» на число учитываемых событий: наступившие по времени либо уже отмеченные принятыми. Если событий нет — возвращает null. Пропуски и отсутствие отметки считаются отдельно. После изменения React Query обновляет данные через `invalidateQueries()`.

## 6. Git

Если есть fork донора, клонируй его, создай ветку `git switch -c medtrack-mobile`, примени отдельный патч `git apply --check ~/Downloads/medtrack_mobile.patch`, затем `git apply ~/Downloads/medtrack_mobile.patch`. Патч рассчитан на исходный донорский архив, а не на уже изменённую ветку. После проверки `git add -A`, `git commit -m "Implement mobile MedTrack PWA"`, `git push -u origin medtrack-mobile`. `.env` не коммить. Если уже работаешь в ветке MedTrack, перенеси файлы из полного архива поверх своей рабочей копии без удаления `.git` и проверь `git status` и `git diff`.

## 7. Проверки и ограничения

8 автоматических тестов FastAPI на SQLite проходят. Мобильные изображения для презентации отрисованы в Chromium на ширине 390 px из TSX/CSS со статической тестовой обвязкой и данными реального FastAPI на SQLite. Это не скриншоты проверенной production-сборки. В среде подготовки недоступен npm registry; Docker, полноценный React/Vite runtime, установка на физическом смартфоне и HTTPS не проверены. Перед сдачей проверь локальную сборку и пересними экраны при необходимости.
