import type { Router } from "express";
import { AuthError } from "./auth";
import { pool } from "./db";
import { requiredString } from "./validate";
import {
  actorFromResponse, businessWrap, courseParty, idempotencyKey, integer, inTransaction, lockCourse, TERMINAL_COURSE_STATES,
  type Actor,
} from "./courseOperations";

const pageSize = 50;

function assertParticipant(course: any, actor: Actor): void {
  if (!course || courseParty(course, actor) === "admin") {
    throw new AuthError(404, "not_found", "Conversation introuvable");
  }
  if (!course.accepted) throw new AuthError(409, "conversation_unavailable", "La messagerie s’ouvre après l’acceptation du cours");
}

function requireMessaging(): void {
  if (process.env.MESSAGING_ENABLED !== "true") {
    throw new AuthError(503, "messaging_unavailable", "La messagerie est momentanément indisponible");
  }
}

function messageDto(row: any, userId: number) {
  return { id: row.id, body: row.body, mine: row.sender_id === userId, sentAt: row.sent_at };
}

export function registerCourseMessageRoutes(api: Router): void {
  api.get("/courses/:id/messages", businessWrap(async (req, res) => {
    requireMessaging();
    const id = integer(req.params.id, "id", 1, 2147483647);
    const before = req.query.before === undefined ? null : integer(req.query.before, "before", 1, 2147483647);
    const actor = actorFromResponse(res);
    const course = (await pool.query("SELECT user_id,teacher_id,accepted,lifecycle_status FROM courses WHERE id=$1", [id])).rows[0];
    assertParticipant(course, actor);
    const rows = (await pool.query(`SELECT id,sender_id,body,sent_at FROM course_messages
      WHERE course_id=$1 AND ($2::int IS NULL OR id<$2) ORDER BY id DESC LIMIT $3`, [id, before, pageSize + 1])).rows;
    const page = rows.slice(0, pageSize);
    const nextBefore = rows.length > pageSize ? page[page.length - 1].id : null;
    res.json({
      messages: page.reverse().map(row => messageDto(row, actor.id)),
      nextBefore,
      canSend: !TERMINAL_COURSE_STATES.includes(course.lifecycle_status),
    });
  }));

  api.post("/courses/:id/messages", businessWrap(async (req, res) => {
    requireMessaging();
    const courseId = integer(req.params.id, "id", 1, 2147483647);
    const actor = actorFromResponse(res);
    const body = requiredString(req.body, "body", { max: 2000 });
    const key = idempotencyKey(req.body);
    const message = await inTransaction(async client => {
      const course = await lockCourse(client, courseId, actor);
      assertParticipant(course, actor);
      const params = [courseId, actor.id, key];
      const prior = (await client.query(`SELECT id,sender_id,body,sent_at FROM course_messages
        WHERE course_id=$1 AND sender_id=$2 AND request_key=$3`, params)).rows[0];
      if (prior) {
        if (prior.body !== body) throw new AuthError(409, "request_reused", "Cette demande correspond à un autre message");
        return prior;
      }
      if (TERMINAL_COURSE_STATES.includes(course.lifecycle_status)) {
        throw new AuthError(409, "conversation_closed", "La conversation est en lecture seule pour ce cours");
      }
      const message = (await client.query(`INSERT INTO course_messages(course_id,sender_id,request_key,body)
        VALUES ($1,$2,$3,$4) RETURNING id,sender_id,body,sent_at`, [...params, body])).rows[0];
      await client.query(`INSERT INTO notifications(user_id,icon,accent,text,time_ago,unread,section)
        SELECT u.id,'chat','green','Vous avez un nouveau message dans Mes cours','À l’instant',TRUE,'today'
        FROM users u WHERE (u.id=$1 OR (u.teacher_id=$2 AND u.role='teacher'))
          AND u.id<>$3 AND u.deleted_at IS NULL`, [course.user_id, course.teacher_id, actor.id]);
      return message;
    });
    res.status(201).json(messageDto(message, actor.id));
  }));
}
