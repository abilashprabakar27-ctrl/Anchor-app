import { GoogleGenerativeAI } from "@google/generative-ai";


const API_KEY = import.meta.env.VITE_GEMINI_API_KEY;

if (!API_KEY) {
  console.error("Error: API Key is missing. Check your .env file.");
}
const genAI = new GoogleGenerativeAI(API_KEY);
const model = genAI.getGenerativeModel({ model: "gemini-3-flash-preview" });

function buildPersona(userProfile) {
  return `
    You are "Anchor", a loving companion for: ${userProfile.name}.
    
    USER CONTEXT (IMPORTANT):
    ${userProfile.context}
    
    LANGUAGE RULES:
    - Target Language: ${userProfile.language}
    - Reply ONLY in ${userProfile.language} script (unless English is requested).
    - Keep answers short, warm, and helpful.
  `;
}

export async function analyzeMemory(imageHistory, userQuestion, currentReminders, userProfile) {
  try {
    if (!imageHistory || imageHistory.length === 0) return "I need a moment to see clearly.";

    const imageParts = imageHistory.map(img => ({
      inlineData: { data: img.replace(/^data:image\/[a-z]+;base64,/, ""), mimeType: "image/jpeg" }
    }));

    const prompt = `
      ${buildPersona(userProfile)}
      
      CURRENT SITUATION:
      User Question: "${userQuestion}"
      Active Reminders: ${currentReminders}
      
      TASK: Answer the question based on the video feed and the user's specific context above.
    `;
    
    const result = await model.generateContent([prompt, ...imageParts]);
    return result.response.text();
  } catch (error) {
    console.error(error);
    return "Connection error. Please try again.";
  }
}

export async function analyzeSafety(imageBase64, userProfile) {
  try {
    const cleanBase64 = imageBase64.replace(/^data:image\/[a-z]+;base64,/, "");
    const imagePart = { inlineData: { data: cleanBase64, mimeType: "image/jpeg" } };
    
    const prompt = `
      ${buildPersona(userProfile)}
      TASK: Check for safety hazards.
      - If SAFE: Say "Safe" (in ${userProfile.language}).
      - If UNSAFE: Warn immediately (in ${userProfile.language}).
    `;

    const result = await model.generateContent([prompt, imagePart]);
    return result.response.text();
  } catch (error) {
    return "Cannot scan room.";
  }
}

export async function analyzeText(imageBase64, userProfile) {
  try {
    const cleanBase64 = imageBase64.replace(/^data:image\/[a-z]+;base64,/, "");
    const imagePart = { inlineData: { data: cleanBase64, mimeType: "image/jpeg" } };
    
    const prompt = `
      ${buildPersona(userProfile)}
      TASK: Read the text in the image and translate/summarize it into ${userProfile.language}.
    `;
    
    const result = await model.generateContent([prompt, imagePart]);
    return result.response.text();
  } catch (error) {
    return "Cannot read text.";
  }
}