import { EventEmitter } from "node:events";

class PlatformEventBus extends EventEmitter {}

const eventBus = new PlatformEventBus();

// Event listeners for auditing and observability
eventBus.on("userRegistered", ({ id, username, email, role }) => {
  console.log(`[event:userRegistered] User ${username} (${email}) registered as ${role} [id=${id}]`);
});

eventBus.on("userLoggedIn", ({ id, username, role }) => {
  console.log(`[event:userLoggedIn] User ${username} (${role}) logged in [id=${id}]`);
});

eventBus.on("noteCreated", ({ id, title, owner }) => {
  console.log(`[event:noteCreated] Note "${title}" created by owner=${owner} [id=${id}]`);
});

eventBus.on("chatMessage", ({ room, sender, message }) => {
  console.log(`[event:chatMessage] Room="${room}" Sender="${sender}" Message="${message}"`);
});

export default eventBus;
