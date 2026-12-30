from app.api.documents import router as documents_router
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.models.financial_metric import FinancialMetric
from app.models.conversation import Conversation
from app.models.message import Message
from app.api.chat import router as chat_router
from app.api.comparison import router as comparison_router

# Database imports
from app.database import engine, Base
# Model imports
from app.models.user import User
from app.models.document import Document

# API imports
from app.api.auth import router as auth_router

from app.models.document_chunk import DocumentChunk
# Create database tables
Base.metadata.create_all(bind=engine)



# Initialize FastAPI
app = FastAPI(
    title="FinSight AI",
    description="AI-powered Financial Report Analysis using Agentic RAG",
    version="1.0.0"
)
app.include_router(chat_router)

# CORS configuration
# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://finsight-frontend-7b8j.onrender.com",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Include authentication routes
app.include_router(auth_router)
app.include_router(documents_router)
app.include_router(comparison_router)
# Home route
@app.get("/")
def home():
    return {
        "message": "Welcome to FinSight AI API",
        "status": "Running"
    }


# Health check
@app.get("/health")
def health_check():
    return {
        "status": "Healthy"
    }


# Database test
@app.get("/db-test")
def database_test():
    try:
        with engine.connect() as connection:
            return {
                "message": "PostgreSQL connected successfully!"
            }
    except Exception as e:
        return {
            "error": str(e)
        }
