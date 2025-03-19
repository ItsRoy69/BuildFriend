import Tesseract from 'tesseract.js';
import cv from '@techstark/opencv-js'; // Use @techstark/opencv-js

// Extracts text from an image using Tesseract.js
export const extractTextFromImage = async (file: File): Promise<string | null> => {
  try {
    const { data: { text } } = await Tesseract.recognize(file, 'eng');
    return text;
  } catch (error) {
    console.error('Error extracting text from image:', error);
    return null;
  }
};

// Extracts visual elements (e.g., buttons, shapes) from an image using OpenCV
export const extractVisualElements = async (file: File): Promise<any> => {
  try {
    const img = await loadImage(file);
    const elements = detectShapes(img); // Detect shapes and UI elements
    return elements;
  } catch (error) {
    console.error('Error extracting visual elements from image:', error);
    return null;
  }
};

// Helper function to load an image into OpenCV
const loadImage = (file: File): Promise<any> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, img.width, img.height);
          const mat = cv.matFromImageData(imgData);
          resolve(mat);
        } else {
          reject(new Error('Could not get canvas context'));
        }
      };
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

// Detects shapes and UI elements in an image using OpenCV
const detectShapes = (img: any): any => {
  // Convert the image to grayscale
  const gray = new cv.Mat();
  cv.cvtColor(img, gray, cv.COLOR_RGBA2GRAY, 0);

  // Apply edge detection
  const edges = new cv.Mat();
  cv.Canny(gray, edges, 50, 150);

  // Find contours
  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  cv.findContours(edges, contours, hierarchy, cv.RETR_LIST, cv.CHAIN_APPROX_SIMPLE);

  // Extract bounding boxes for detected shapes
  const elements = [];
  for (let i = 0; i < contours.size(); i++) {
    const contour = contours.get(i);
    const rect = cv.boundingRect(contour);
    elements.push({
      type: 'shape', // You can refine this to detect specific shapes (e.g., buttons, text boxes)
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
    });
  }

  // Clean up
  img.delete();
  gray.delete();
  edges.delete();
  contours.delete();
  hierarchy.delete();

  return elements;
};