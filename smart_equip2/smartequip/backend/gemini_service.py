
import os
from pathlib import Path

from dotenv import load_dotenv
from google import genai

# Load environment variables from backend/.env
load_dotenv(Path(__file__).parent / ".env")

api_key = os.getenv("GEMINI_API_KEY")

if not api_key:
    raise RuntimeError("GEMINI_API_KEY is missing from .env")

client = genai.Client(api_key=api_key)


def generate_ai_response(message: str) -> str:
    """Generate a response using Google Gemini."""

    response = client.models.generate_content(
        model="gemini-2.5-flash",
        contents=message
    )

    return response.text or "No response generated."
