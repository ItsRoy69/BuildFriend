import Tesseract from 'tesseract.js';

export const extractTextFromImage = async (file: File): Promise<string | null> => {
  try {
    const { data: { text } } = await Tesseract.recognize(file, 'eng');
    return text;
  } catch (error) {
    console.error('Error extracting text from image:', error);
    return null;
  }
};
