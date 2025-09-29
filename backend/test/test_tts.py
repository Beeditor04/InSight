import requests

url = "http://localhost:8000/voice-agent/tts"
data = {"text": "hello world my name is name", "lang": "en"}
response = requests.post(url, data=data)
print(response.content)
with open("output.mp3", "wb") as f:
    f.write(response.content)
print("Saved TTS audio to output.mp3")