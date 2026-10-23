# Локальный вход закрытого пилота

Решение: [ADR-0010](adr/0010-local-authentication-for-closed-pilot.md).

## Запуск

1. Скопировать `.env.example` в локальный `.env`, настроить DATABASE_URL и
   APP_ORIGIN. Для обычного Vite dev: `APP_ORIGIN=http://localhost:5173`.
2. Поднять PostgreSQL: `docker compose up -d postgres`. Применить миграции
   отдельным шагом. Для локального `.env`:

   ```sh
   node --env-file=.env --experimental-strip-types src/database/scripts/migrate.ts
   ```

   При передаче DATABASE_URL через окружение использовать `npm run db:migrate`.

3. `npm run build`, затем `npm run auth:manage -- create`.
   Команда спрашивает email и дважды пароль (15–128 символов, ввод скрыт).
   Пароль не передавать аргументом/через shell history. Передать начальные
   данные врачу по согласованному защищённому каналу.
4. Запустить backend `npm run start:dev`, frontend `npm run dev`.
   Vite проксирует `/api` в Nest; браузер использует origin фронтенда.
5. Врач входит, обязательно меняет начальный пароль, затем входит снова.
   Только после этого доступны пациенты. Кабинет изначально пуст.

## Операции администратора

После сборки, с правильным окружением:

```sh
npm run auth:manage -- create
npm run auth:manage -- reset
npm run auth:manage -- disable
npm run auth:manage -- cleanup
```

`create` атомарно создаёт пользователя, организацию, membership и password
credential. `reset` требует новый начальный пароль и отзывает все сессии.
`disable` блокирует пользователя и отзывает сессии. Команды не выводят
credentials и SQL-ошибки. `cleanup` удаляет истёкшие сессии и buckets;
запускать ежедневно через cron/job того же deployment с тем же окружением.
Приложение проверяет expiry независимо от cleanup.

Публичной регистрации, email recovery, приглашений и переключения кабинетов
нет. Email — регистронезависимый login identifier, подтверждение владения
в пилоте выполняет оператор при выдаче доступа. Нельзя добавлять сотрудников
в существующий кабинет без проектирования политики совместной работы.

## HTTP

- POST `/api/v1/auth/login`: email/password; устанавливает cookie, возвращает identity.
- GET `/api/v1/auth/me`: userId/email/organizationId/membershipId/role/mustChangePassword.
- POST `/api/v1/auth/password`: currentPassword/newPassword; отзывает все сессии, 204.
- POST `/api/v1/auth/logout`: отзывает текущую сессию, очищает cookie, 204; идемпотентен.
- Все остальные controller endpoints требуют сессию по умолчанию.
- Patients требуют patients:read или patients:write; doctor имеет оба права.
- Маршрут обязан объявить право через `@RequirePermission` либо явно
  отметиться как `@AuthenticatedOnly`. Маршрут без одного из этих декораторов
  отвечает 403: новый контроллер с tenant-owned данными не может открыться
  молча из-за забытого декоратора.

На unsafe requests обязательны точный `Origin: APP_ORIGIN` и
`X-Medved-Request: 1`. CORS не включён. SameSite=Lax — дополнительная защита.
Фронт использует JSON и generated OpenAPI client. После изменения backend
перегенерировать клиент `npm run api:generate` во frontend при работающем API.
Swagger доступен только вне production.

Смена пароля отзывает все сессии. TTL по умолчанию: 12 часов абсолютно,
30 минут без активности (SESSION_HOURS и SESSION_IDLE_MINUTES). Активность
обновляется только для ещё действующей сессии. Уже начавшийся запрос может
завершиться после отзыва; новые запросы отклоняются.

Ограничения: 10 неудачных попыток входа на email / 15 минут, 10 смен пароля
на user / 15 минут, 40 изменяющих auth requests на IP / 15 минут. Успешный вход
и успешная смена пароля освобождают свой bucket, поэтому обычная работа врача
в лимит не упирается. Серия неудачных попыток по-прежнему блокирует вход по
этому email до конца окна — ограничение по аккаунту всегда даёт такую
возможность знающему email, и закрывается это не лимитом, а следующими
мерами (CAPTCHA, уведомления). Ключи buckets — SHA-256, но хеши email/IP
не считаются анонимными; доступ к таблице ограничен. Общий IP врача/NAT делит
IP-лимит с другими пользователями. Это начальные лимиты пилота.

## Deployment и SSR

Один публичный HTTPS origin, например `https://medved.example`:

```nginx
location /api/ {
    proxy_pass http://backend:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
location / {
    proxy_pass http://frontend:3000;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Настроить `APP_ORIGIN` на backend и `API_INTERNAL_ORIGIN` на frontend.
SvelteKit deployment adapter должен корректно определять публичный HTTPS
origin (для adapter-node — `ORIGIN`). Не делать API напрямую доступным извне.
`TRUSTED_PROXY` backend — конкретные IP/CIDR доверенного ingress через запятую
либо предопределённые наборы `loopback`/`linklocal`/`uniquelocal`. Значения
вроде `true` или `*` отклоняются валидацией окружения: они заставили бы
доверять любому `X-Forwarded-For`, и клиент подменил бы свой IP, обойдя лимит.
Без `TRUSTED_PROXY` используется peer IP, поэтому за proxy все клиенты попадут
в общий IP bucket — задавать его обязательно при deployment за ingress.
Nest слушает 0.0.0.0 в контейнерном deployment; экспонировать порт только
во внутренней сети.

На HTTPS cookie называется `__Host-medved-session`, Secure/HttpOnly/Path=/,
без Domain. Локально HTTP — `medved-session`. SSR пересылает только эту cookie
в доверенный API, не следует redirect и не разделяет пользовательский клиент
между запросами. Все страницы и ответы API имеют Cache-Control: no-store.

Frontend server load выполняет GET; для будущих server actions понадобится
явно передать Origin и X-Medved-Request, не обходя API-защиту.

## Проверки

`npm run lint`, `npm run build`, `npm test`, `npm run test:e2e`.

E2E работает только с выделенной БД `medved_auth_test`: прогон очищает таблицы
целиком, поэтому рабочая база в `TEST_DATABASE_URL` недопустима и отклоняется
проверкой имени. Отдельный инстанс поднимается из того же compose-файла:

```sh
docker compose up -d postgres-test
npm run test:e2e
```

Контейнер держит данные в tmpfs, а миграции применяются автоматически перед
первым тестом (`test/support/global-setup.ts`) — отдельный шаг не нужен.
Адрес по умолчанию — `postgres://medved:medved@127.0.0.1:55439/medved_auth_test`,
переопределяется `TEST_DATABASE_URL`.

Существующие dev-tenant IDs сохраняются миграцией как inactive организации
без memberships. Их пациенты не удаляются и не появляются у новых врачей.
Seed больше не удаляет пациентов всех организаций.

Вход не закрывает остальные production gates: audit и требования baseline
остаются отдельными задачами. Keycloak может быть привязан позже по
(issuer, subject) к существующему user.id; не объединять аккаунты по одному email.
