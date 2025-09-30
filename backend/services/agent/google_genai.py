import os
import asyncio
from dotenv import load_dotenv
from llama_index.core import Settings
from llama_index.core.agent.workflow import FunctionAgent
from services.agent.prompt import SYSTEM_PROMPT
from services.agent.tools import TOOLS

load_dotenv()

import llama_index.core

llama_index.core.set_global_handler("simple")

#==== GoogleGenAI

# google_api_key = os.getenv("GOOGLE_API_KEY")
# google_model = os.getenv("GOOGLE_MODEL", "gemini-2.0-flash")

# print(f"Using Google model: {google_model}")
# from llama_index.llms.google_genai import GoogleGenAI

# llm = GoogleGenAI(model=google_model, api_key=google_api_key)


from llama_index.llms.groq import Groq
groq_api_key = os.getenv("GROQ_API_KEY")
groq_model = "meta-llama/llama-4-scout-17b-16e-instruct"

print(f"Using Groq model: {groq_model}")
llm = Groq(model=groq_model, api_key=groq_api_key)

Settings.llm = llm

LLMAgent = FunctionAgent(
    tools=TOOLS,
    llm=llm,
    system_prompt=SYSTEM_PROMPT,
    verbose=True,
    max_iterations=3,
)



async def ask_gemini(msg, ctx, memory, max_retries=5, delay=2):
    for attempt in range(max_retries):
        try:
            # Use a new memory for each run to avoid token bloat
            print("HERE!!", msg)
            response = await LLMAgent.run(msg, ctx=ctx, memory=memory)
            print("RESPONSE:", response)
            return response.response if hasattr(response, "response") else str(response)
        except Exception as e:
            if hasattr(e, "args") and any("503" in str(arg) for arg in e.args):
                print(f"Gemini 503 error, retrying in {delay}s (attempt {attempt+1}/{max_retries})...")
                await asyncio.sleep(delay)
            else:
                raise
    raise RuntimeError("Gemini server unavailable after retries.")