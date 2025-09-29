import uuid

class SessionManager:
    def __init__(self):
        self.sessions = {}
    async def create(self):
        sid = str(uuid.uuid4())
        self.sessions[sid] = {}
        return sid
    def get(self, sid):
        return self.sessions.get(sid)