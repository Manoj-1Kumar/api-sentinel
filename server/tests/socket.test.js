process.env.JWT_SECRET = "test-socket-secret";
process.env.NODE_ENV = "test";

const http = require("http");
const jwt = require("jsonwebtoken");
const { initSocket, emitToUser } = require("../config/socket");

describe("Socket.IO Authentication & Room Isolation", () => {
  let server;
  let io;

  beforeAll((done) => {
    server = http.createServer();
    io = initSocket(server);
    server.listen(0, "127.0.0.1", done);
  });

  afterAll((done) => {
    io.close(() => {
      done();
    });
  });

  test("rejects connection without JWT token", (done) => {
    const middlewares = io._nsps.get("/")._fns;
    const authMw = middlewares[0];
    const fakeSocket = { handshake: { auth: {} } };

    authMw(fakeSocket, (err) => {
      expect(err).toBeInstanceOf(Error);
      expect(err.message).toMatch(/Authentication required/i);
      done();
    });
  });

  test("rejects connection with invalid JWT token", (done) => {
    const middlewares = io._nsps.get("/")._fns;
    const authMw = middlewares[0];
    const fakeSocket = { handshake: { auth: { token: "invalid.jwt.token" } } };

    authMw(fakeSocket, (err) => {
      expect(err).toBeInstanceOf(Error);
      expect(err.message).toMatch(/Invalid authentication token/i);
      done();
    });
  });

  test("authenticates valid JWT token and attaches userId", (done) => {
    const token = jwt.sign({ id: "user-123" }, process.env.JWT_SECRET);
    const middlewares = io._nsps.get("/")._fns;
    const authMw = middlewares[0];
    const fakeSocket = { handshake: { auth: { token } } };

    authMw(fakeSocket, (err) => {
      expect(err).toBeUndefined();
      expect(fakeSocket.userId).toBe("user-123");
      done();
    });
  });

  test("emitToUser targets only the specified user room", () => {
    const emitSpy = jest.fn();
    const toSpy = jest.spyOn(io, "to").mockReturnValue({ emit: emitSpy });

    const sent = emitToUser("user-abc", "incident:created", { id: "inc-1" });
    expect(sent).toBe(true);
    expect(toSpy).toHaveBeenCalledWith("user:user-abc");
    expect(emitSpy).toHaveBeenCalledWith("incident:created", { id: "inc-1" });

    toSpy.mockRestore();
  });
});
