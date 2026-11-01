#!/usr/bin/env bash
set -euo pipefail

BASE="${BASE_URL:-http://localhost:8080/api/v1}"
ADMIN_USER="${ADMIN_USERNAME:-admin}"
ADMIN_PASS="${ADMIN_PASSWORD:-admin123}"

need() {
  command -v "$1" >/dev/null 2>&1 || {
    echo "missing dependency: $1" >&2
    exit 1
  }
}
need curl
need jq

api() {
  local method="$1" path="$2" body="${3:-}" token="${4:-}"
  local args=(-fsS -X "$method" "$BASE$path" -H 'Content-Type: application/json')
  if [[ -n "$token" ]]; then
    args+=(-H "Authorization: Bearer $token")
  fi
  if [[ -n "$body" ]]; then
    args+=(-d "$body")
  fi
  curl "${args[@]}"
}

echo "==> health"
api GET /health | jq -e '.status == "ok"' >/dev/null
echo "ok"

echo "==> login"
TOKEN=$(api POST /auth/login "{\"username\":\"$ADMIN_USER\",\"password\":\"$ADMIN_PASS\"}" | jq -r '.data.token')
[[ -n "$TOKEN" && "$TOKEN" != "null" ]]
echo "ok"

echo "==> force pay timing = both"
api PUT /admin/settings '{
  "name":"小满食堂",
  "slogan":"好好吃饭，慢慢生活",
  "notice":"本店所有菜品现点现做",
  "businessHours":"10:30 - 21:30",
  "phone":"0571-8888 6666",
  "address":"杭州市西湖区文三路 88 号",
  "payTiming":"both",
  "serviceCallEnabled":true
}' "$TOKEN" >/dev/null
echo "ok"

echo "==> menu + tables"
MENU=$(api GET /menu)
echo "$MENU" | jq -e '.data.dishes | length > 0' >/dev/null
api GET /tables | jq -e '.data | length > 0' >/dev/null
echo "ok"

TABLE1="T$(printf '%04d' $((RANDOM % 9000 + 1000)))"
TABLE2="T$(printf '%04d' $((RANDOM % 9000 + 1000)))"
echo "==> create test tables $TABLE1 / $TABLE2"
api POST /admin/tables "{\"no\":\"$TABLE1\",\"seats\":4,\"zone\":\"测试\"}" '' "$TOKEN" >/dev/null
api POST /admin/tables "{\"no\":\"$TABLE2\",\"seats\":4,\"zone\":\"测试\"}" '' "$TOKEN" >/dev/null

echo "==> open table $TABLE1"
SESSION=$(api POST /sessions "{\"tableNo\":\"$TABLE1\"}" | jq -r '.data.session.id')
[[ -n "$SESSION" && "$SESSION" != "null" ]]
echo "session=$SESSION"

echo "==> create postpay order"
ORDER=$(api POST "/sessions/$SESSION/orders" '{
  "items":[{"dishId":"d1","qty":1,"optionIds":["o_large"]}],
  "note":"smoke test",
  "payTiming":"postpay"
}' | jq -r '.data.id')
[[ -n "$ORDER" && "$ORDER" != "null" ]]
api GET "/orders/$ORDER" | jq -e '.data.status == "pending_accept"' >/dev/null
echo "ok order=$ORDER"

echo "==> accept + serve"
api POST "/admin/orders/$ORDER/accept" '' "$TOKEN" | jq -e '.data.status == "cooking"' >/dev/null
api POST "/admin/orders/$ORDER/serve" '' "$TOKEN" | jq -e '.data.status == "served"' >/dev/null
echo "ok"

echo "==> settle + close"
api POST "/admin/sessions/$SESSION/settle" '' "$TOKEN" >/dev/null
api POST "/admin/sessions/$SESSION/close" '' "$TOKEN" >/dev/null
api GET "/sessions/$SESSION" | jq -e '.data.session.status == "closed"' >/dev/null
echo "ok"

echo "==> prepay flow on $TABLE2"
SESSION2=$(api POST /sessions "{\"tableNo\":\"$TABLE2\",\"payTiming\":\"prepay\"}" | jq -r '.data.session.id')
ORDER2=$(api POST "/sessions/$SESSION2/orders" '{
  "items":[{"dishId":"d18","qty":1,"optionIds":["o_less"]}],
  "payTiming":"prepay"
}' | jq -r '.data.id')
api GET "/orders/$ORDER2" | jq -e '.data.status == "pending_pay"' >/dev/null
api POST "/orders/$ORDER2/pay" '{"method":"wechat","outcome":"success"}' | jq -e '.data.order.payStatus == "paid"' >/dev/null
echo "ok"

echo "==> service call"
CALL=$(api POST /service-calls "{\"sessionId\":\"$SESSION2\",\"type\":\"service\",\"note\":\"smoke\"}" | jq -r '.data.id')
api GET /admin/service-calls?status=pending '' "$TOKEN" | jq -e --arg id "$CALL" '.data | map(.id) | index($id) != null' >/dev/null
api POST "/admin/service-calls/$CALL/done" '' "$TOKEN" >/dev/null
echo "ok"

echo "==> close prepay session + cleanup tables"
api POST "/admin/sessions/$SESSION2/close" '' "$TOKEN" >/dev/null
api DELETE "/admin/tables/$TABLE1" '' "$TOKEN" >/dev/null
api DELETE "/admin/tables/$TABLE2" '' "$TOKEN" >/dev/null
echo "ok"

echo
echo "Go API smoke passed ✅"
