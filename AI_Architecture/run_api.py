import uvicorn
import os
from dotenv import load_dotenv

if __name__ == "__main__":
    load_dotenv()
    print("Starting VidyAstra AI FastAPI Server...")
    print("Health check URL: http://localhost:8000/api/ai/health")
    uvicorn.run(
        "api.server:app",
        host=os.getenv("AI_BIND_HOST", "127.0.0.1"),
        port=8000,
        reload=os.getenv("AI_DEV_RELOAD") == "1",
    )
