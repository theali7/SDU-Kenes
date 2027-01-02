// A local stand-in for SDU Platform with invented students. Never point production at it.
// Run: node dev/mock-sdu.mjs   (http://127.0.0.1:8790, client ID "local-bot")
import http from "node:http"
import { createHash, randomUUID } from "node:crypto"
import { pathToFileURL } from "node:url"

const fetched_at = "2027-01-02T09:00:00Z"
export const students = {
  aru: {
    profile: { student_id: "TEST-001", fullname: "Aru Synthetic", email: "test-001@example.invalid", internal: "not-for-the-bot" },
    schedule: [
      { course_code: "TST 102", course_name: "Invented Networks", lesson_type: "Practice", day_of_week: "Tuesday", start_time: "14:30:00", end_time: "15:20:00", room: "X202", teacher: "Teacher B" },
      { course_code: "TST 101", course_name: "Invented <Algebra>", lesson_type: "Lecture", day_of_week: "Monday", start_time: "08:30:00", end_time: "09:20:00", room: "X101", building: "Block X", teacher: "Teacher A" },
      { course_code: "TST 103", course_name: "Invented Writing", weekday: "Monday", start_time: "9:30", end_time: "10:20", is_online: true },
      { course_code: "TST 104", course_name: "Invented Project", room: null }
    ],
    transcript: [
      { semester: 2, course_code: "TST 102", course_name: "Invented Networks", credits: 5, letter_grade: "B+", grade_percent: 87 },
      { semester: 1, course_code: "TST 101", course_name: "Invented <Algebra>", credits: 6, letter_grade: "A", grade_percent: 96 },
      { semester: 2, course_code: "TST 103", course_name: "Invented Writing", credits: 4, letter_grade: null, grade: null, grade_percent: null }
    ]
  },
  dana: {
    profile: { student_id: "TEST-002", fullname: "Dana Synthetic", email: "test-002@example.invalid" },
    schedule: [{ course_code: "TST 201", course_name: "Invented History", day_of_week: 5, start_time: "11:30", end_time: "12:20", room: "Y1" }],
    transcript: [{ semester: 1, course_code: "TST 201", course_name: "Invented History", credits: 3, letter_grade: "C", grade_percent: 65 }]
  }
}

export async function startMock({ port = 0, clientId = "local-bot", redirectUri } = {}) {
  const codes = new Map(), tokens = new Map()
  // Tests change "fail" (path -> status) and read "requests".
  const mock = { fail: {}, requests: [], tokens, students, grantScope: undefined, profileSource: "live_sdu" }

  // What the consent page does when the student presses "Allow" or "Deny".
  mock.decide = (query, student) => {
    const q = new URLSearchParams(query), back = new URL(q.get("redirect_uri"))
    back.searchParams.set("state", q.get("state"))
    if (!student) back.searchParams.set("error", "access_denied")
    else {
      const code = randomUUID()
      codes.set(code, { student, challenge: q.get("code_challenge"), redirect: q.get("redirect_uri"), scope: mock.grantScope ?? q.get("scope") })
      back.searchParams.set("code", code)
    }
    return back.href
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, mock.url), path = url.pathname
    let text = ""
    for await (const chunk of req) text += chunk
    const form = new URLSearchParams(text)
    const send = (status, body, type = "application/json") => {
      res.writeHead(status, { "Content-Type": type })
      res.end(type === "application/json" ? JSON.stringify(body) : body)
    }
    mock.requests.push(req.method + " " + path)
    if (mock.fail[path]) return send(mock.fail[path], { error: "mock_failure" })

    if (path === "/.well-known/oauth-authorization-server") return send(200, {
      issuer: mock.url, authorization_endpoint: mock.url + "/oauth/authorize", token_endpoint: mock.url + "/oauth/token",
      revocation_endpoint: mock.url + "/oauth/revoke", registration_endpoint: mock.url + "/oauth/clients"
    })
    if (path === "/oauth/authorize" && req.method === "GET") {
      const q = url.searchParams
      if (q.get("client_id") !== clientId || q.get("response_type") !== "code" || q.get("code_challenge_method") !== "S256" ||
          !q.get("code_challenge") || !q.get("state") || redirectUri && q.get("redirect_uri") !== redirectUri) return send(400, { error: "invalid_request" })
      const button = (who, label) => `<button name="student" value="${who}">${label}</button> `
      return send(200, `<!doctype html><meta charset="utf-8"><title>Mock SDU Platform</title><h1>Mock SDU Platform</h1>
        <p>Invented students only. Requested: ${q.get("scope").replace(/[^\w: ]/g, "")}</p>
        <form method="post">${Object.keys(students).map(s => button(s, "Allow as " + s)).join("")}${button("", "Deny")}</form>`, "text/html; charset=utf-8")
    }
    if (path === "/oauth/authorize") {
      res.writeHead(303, { Location: mock.decide(url.search, form.get("student")) })
      return res.end()
    }
    if (path === "/oauth/token") {
      const grant = codes.get(form.get("code"))
      codes.delete(form.get("code"))
      const challenge = createHash("sha256").update(form.get("code_verifier") ?? "").digest("base64url")
      if (!grant || form.get("grant_type") !== "authorization_code" || form.get("client_id") !== clientId ||
          form.get("redirect_uri") !== grant.redirect || challenge !== grant.challenge) return send(400, { error: "invalid_grant" })
      const access_token = "mock-token-" + randomUUID()
      tokens.set(access_token, grant)
      return send(200, { access_token, token_type: "Bearer", expires_in: 3600, scope: grant.scope })
    }
    if (path === "/oauth/revoke") {
      tokens.delete(form.get("token"))
      res.writeHead(200)
      return res.end()
    }
    const kind = path.match(/^\/api\/integrations\/v1\/(profile|schedule|transcript)$/)?.[1]
    if (!kind) return send(404, { error: "not_found" })
    const grant = tokens.get(req.headers.authorization?.replace("Bearer ", ""))
    if (!grant) return send(401, { error: "invalid_token" })
    if (!grant.scope.split(" ").includes(kind + ":read")) return send(403, { error: "insufficient_scope" })
    const data = students[grant.student][kind]
    send(200, { source: mock.profileSource, fetched_at, ...(kind === "profile" ? data : { [kind === "transcript" ? "courses" : kind]: data }) })
  })
  await new Promise(resolve => server.listen(port, "127.0.0.1", resolve))
  mock.url = `http://127.0.0.1:${server.address().port}`
  mock.close = () => new Promise(resolve => { server.close(resolve); server.closeAllConnections() })
  return mock
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href)
  console.log("Mock SDU Platform: " + (await startMock({ port: 8790 })).url)
