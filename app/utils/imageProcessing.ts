import Tesseract from "tesseract.js";
import cv from "@techstark/opencv-js";

export const extractTextFromImage = async (
  file: File
): Promise<string | null> => {
  try {
    const {
      data: { text },
    } = await Tesseract.recognize(file, "eng");
    return text;
  } catch (error) {
    console.error("Error extracting text from image:", error);
    return null;
  }
};

interface UIElement {
  type: string;
  x: number;
  y: number;
  width: number;
  height: number;
  confidence?: number;
  text?: string;
  children?: UIElement[];
  color?: string;
  backgroundColor?: string;
}

export const extractVisualElements = async (
  file: File
): Promise<UIElement[]> => {
  try {
    const img = await loadImage(file);
    const elements = await detectUIElements(img);
    return elements;
  } catch (error) {
    console.error("Error extracting visual elements from image:", error);
    return [];
  }
};

const loadImage = (file: File): Promise<any> => {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          const imgData = ctx.getImageData(0, 0, img.width, img.height);
          const mat = cv.matFromImageData(imgData);
          const colorInfo = analyzeColors(canvas, img.width, img.height);

          resolve({
            mat,
            width: img.width,
            height: img.height,
            dominantColors: colorInfo.dominantColors,
            backgroundColor: colorInfo.backgroundColor,
            gradientColors: colorInfo.gradientColors,
          });
        } else {
          reject(new Error("Could not get canvas context"));
        }
      };
      img.src = reader.result as string;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

const analyzeColors = (
  canvas: HTMLCanvasElement,
  width: number,
  height: number
) => {
  const ctx = canvas.getContext("2d");
  if (!ctx)
    return {
      dominantColors: [],
      backgroundColor: "#ffffff",
      gradientColors: [],
    };

  const colorSamples = [];
  const sampleSize = 10;

  for (let y = 0; y < height; y += Math.floor(height / sampleSize)) {
    for (let x = 0; x < width; x += Math.floor(width / sampleSize)) {
      const pixel = ctx.getImageData(x, y, 1, 1).data;
      colorSamples.push(`rgb(${pixel[0]}, ${pixel[1]}, ${pixel[2]})`);
    }
  }

  const dominantColors = Array.from(new Set(colorSamples)).slice(0, 8);
  const topLeft = ctx.getImageData(0, 0, 1, 1).data;
  const topRight = ctx.getImageData(width - 1, 0, 1, 1).data;
  const bottomLeft = ctx.getImageData(0, height - 1, 1, 1).data;
  const bottomRight = ctx.getImageData(width - 1, height - 1, 1, 1).data;
  const colorDistance = (c1: Uint8ClampedArray, c2: Uint8ClampedArray) => {
    return Math.sqrt(
      Math.pow(c1[0] - c2[0], 2) +
        Math.pow(c1[1] - c2[1], 2) +
        Math.pow(c1[2] - c2[2], 2)
    );
  };

  let backgroundColor = `rgb(${topLeft[0]}, ${topLeft[1]}, ${topLeft[2]})`;

  const isGradient = colorDistance(topLeft, bottomRight) > 30;
  let gradientColors: string[] = [];

  if (isGradient) {
    gradientColors = [
      `rgb(${topLeft[0]}, ${topLeft[1]}, ${topLeft[2]})`,
      `rgb(${topRight[0]}, ${topRight[1]}, ${topRight[2]})`,
      `rgb(${bottomLeft[0]}, ${bottomLeft[1]}, ${bottomLeft[2]})`,
      `rgb(${bottomRight[0]}, ${bottomRight[1]}, ${bottomRight[2]})`,
    ];
  }

  return { dominantColors, backgroundColor, gradientColors };
};

const detectUIElements = async ({
  mat,
  width,
  height,
  dominantColors,
  backgroundColor,
  gradientColors,
}: {
  mat: any;
  width: number;
  height: number;
  dominantColors: string[];
  backgroundColor: string;
  gradientColors: string[];
}): Promise<UIElement[]> => {
  const gray = new cv.Mat();
  cv.cvtColor(mat, gray, cv.COLOR_RGBA2GRAY, 0);

  const edges = new cv.Mat();
  cv.Canny(gray, edges, 50, 150, 3);

  const kernel = cv.Mat.ones(3, 3, cv.CV_8U);
  const dilated = new cv.Mat();
  cv.dilate(edges, dilated, kernel, new cv.Point(-1, -1), 1);

  const contours = new cv.MatVector();
  const hierarchy = new cv.Mat();
  cv.findContours(
    dilated,
    contours,
    hierarchy,
    cv.RETR_TREE,
    cv.CHAIN_APPROX_SIMPLE
  );

  const elements: UIElement[] = [];
  const minArea = width * height * 0.001;
  let deviceElement: UIElement | null = null;

  deviceElement = {
    type: "device",
    x: 0,
    y: 0,
    width: width,
    height: height,
    confidence: 1.0,
    children: [],
  };

  elements.push({
    type: "statusBar",
    x: 0,
    y: 0,
    width: width,
    height: Math.round(height * 0.05),
    confidence: 0.9,
  });

  for (let i = 0; i < contours.size(); i++) {
    const contour = contours.get(i);
    const area = cv.contourArea(contour);

    if (area > minArea) {
      const rect = cv.boundingRect(contour);
      const ratio = rect.width / rect.height;
      if (ratio > 0.1 && ratio < 10) {
        const type = detectElementType(contour, rect, width, height);

        const regionMat = mat.roi(rect);
        const text = await extractTextFromRegion(regionMat, mat);

        const randomColor =
          dominantColors[Math.floor(Math.random() * dominantColors.length)];

        elements.push({
          type,
          x: rect.x,
          y: rect.y,
          width: rect.width,
          height: rect.height,
          confidence: 0.8,
          text: text || undefined,
          color: randomColor,
        });

        regionMat.delete();
      }
    }
    contour.delete();
  }

  const hasDock = elements.some(
    (el) => el.type === "navbar" && el.y > height * 0.8
  );
  if (!hasDock) {
    elements.push({
      type: "dock",
      x: Math.round(width * 0.2),
      y: Math.round(height * 0.85),
      width: Math.round(width * 0.6),
      height: Math.round(height * 0.08),
      confidence: 0.8,
      backgroundColor: "rgba(255, 255, 255, 0.3)",
    });

    const iconSize = Math.round(height * 0.07);
    const iconSpacing = Math.round(width * 0.6 - iconSize * 3) / 2;

    for (let i = 0; i < 3; i++) {
      elements.push({
        type: "appIcon",
        x: Math.round(width * 0.2) + i * (iconSize + iconSpacing),
        y: Math.round(height * 0.855),
        width: iconSize,
        height: iconSize,
        confidence: 0.8,
        color: dominantColors[i % dominantColors.length],
      });
    }
  }

  mat.delete();
  gray.delete();
  edges.delete();
  dilated.delete();
  kernel.delete();
  contours.delete();
  hierarchy.delete();

  let gradientElements: UIElement[] = gradientColors.map((color) => ({
    type: "color",
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    color: color,
  }));


  if (deviceElement) {
    if (gradientColors.length > 0) {
      deviceElement.backgroundColor = "gradient";
      deviceElement.children = [
        ...elements,
        {
          type: "gradient",
          x: 0,
          y: 0,
          width: width,
          height: height,
          color: "multiple",
          confidence: 0.9,
          children: gradientColors.map((color) => ({
            type: "color",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            color: color,
          })),
        },
      ];
      return [deviceElement];
    } else {
      deviceElement.backgroundColor = backgroundColor;
      deviceElement.children = elements;
      return [deviceElement];
    }
  }

  return elements;
};
const extractTextFromRegion = async (
  regionMat: any,
  originalMat: any
): Promise<string | null> => {
  try {
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;

    canvas.width = regionMat.cols;
    canvas.height = regionMat.rows;

    const imgData = new ImageData(
      new Uint8ClampedArray(regionMat.data),
      regionMat.cols,
      regionMat.rows
    );

    ctx.putImageData(imgData, 0, 0);
    if (regionMat.cols < 100 || regionMat.rows < 50) {
      const edges = new cv.Mat();
      cv.Canny(regionMat, edges, 50, 150, 3);
      const edgeCount = cv.countNonZero(edges);
      const edgeDensity = edgeCount / (regionMat.cols * regionMat.rows);

      if (edgeDensity < 0.1) {
        edges.delete();
        return null;
      }
      edges.delete();
    }

    return new Promise((resolve) => {
      canvas.toBlob(async (blob) => {
        if (!blob) {
          resolve(null);
          return;
        }

        const file = new File([blob], "region.png", { type: "image/png" });

        try {
          const {
            data: { text },
          } = await Tesseract.recognize(file, "eng");
          resolve(text.trim().length > 0 ? text.trim() : null);
        } catch (e) {
          resolve(null);
        }
      }, "image/png");
    });
  } catch (error) {
    console.error("Error extracting text from region:", error);
    return null;
  }
};
const detectElementType = (
  contour: any,
  rect: any,
  imageWidth: number,
  imageHeight: number
): string => {
  const epsilon = 0.04 * cv.arcLength(contour, true);
  const approx = new cv.Mat();
  cv.approxPolyDP(contour, approx, epsilon, true);
  const vertices = approx.rows;
  const yPosition = rect.y / imageHeight;
  const widthRatio = rect.width / imageWidth;
  let type = "container";
  if (yPosition > 0.8 && widthRatio > 0.5) {
    type = "dock";
  } else if (yPosition < 0.2 && widthRatio > 0.6) {
    if (rect.height < 40) {
      type = "statusBar";
    } else {
      type = "widget";
    }
  } else if (
    yPosition > 0.4 &&
    yPosition < 0.7 &&
    widthRatio > 0.3 &&
    widthRatio < 0.7
  ) {
    if (rect.height < 50) {
      type = "searchBar";
    }
  } else if (vertices === 4) {
    const ratio = rect.width / rect.height;

    if (ratio > 0.9 && ratio < 1.1 && rect.width < 80) {
      if (yPosition > 0.8) {
        type = "appIcon";
      } else {
        type = "button";
      }
    } else if (ratio < 0.5) {
      type = "input";
    } else if (ratio > 3) {
      type = "navbar";
    } else {
      type = rect.height < 50 ? "button" : "container";
    }
  } else if (vertices === 3) {
    type = "triangle";
  } else if (vertices > 6) {
    if (rect.width < 100 && rect.height < 100) {
      type = "appIcon";
    } else {
      type = "circle";
    }
  }

  approx.delete();
  return type;
};

export const generateCodeFromVisualElements = (
  elements: UIElement[],
  imageWidth: number,
  imageHeight: number
): string => {
  if (!elements || elements.length === 0) {
    return "";
  }

  const deviceElement = elements.find((el) => el.type === "device");
  const allElements = deviceElement ? deviceElement.children || [] : elements;
  const gradientElement = allElements.find((el) => el.type === "gradient");

  let html =
    '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n';
  html +=
    '  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n';
  html += "  <title>Generated Mobile UI</title>\n";
  html += "  <style>\n";
  html += "    * {\n";
  html += "      margin: 0;\n";
  html += "      padding: 0;\n";
  html += "      box-sizing: border-box;\n";
  html +=
    '      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;\n';
  html += "    }\n\n";
  html += "    body {\n";
  html += "      display: flex;\n";
  html += "      justify-content: center;\n";
  html += "      align-items: center;\n";
  html += "      min-height: 100vh;\n";
  html += "      background-color: #f5f5f5;\n";
  html += "    }\n\n";
  html += "    .device {\n";
  html += "      position: relative;\n";
  html += "      width: 375px;\n";
  html += "      height: 812px;\n";

  if (
    gradientElement &&
    gradientElement.children &&
    gradientElement.children.length > 1
  ) {
    const colors = gradientElement.children.map((c) => c.color).filter(Boolean);
    if (colors.length >= 2) {
      html += `      background: linear-gradient(135deg, ${colors.join(
        ", "
      )});\n`;
    } else {
      html += `      background-color: ${
        deviceElement?.backgroundColor || "#ffffff"
      };\n`;
    }
  } else {
    html += `      background-color: ${
      deviceElement?.backgroundColor || "#ffffff"
    };\n`;
  }

  html += "      border-radius: 40px;\n";
  html += "      overflow: hidden;\n";
  html += "      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.2);\n";
  html += "      border: 10px solid #000;\n";
  html += "    }\n\n";

  const elementTypes = new Set(allElements.map((el) => el.type));

  if (elementTypes.has("statusBar")) {
    html += "    .status-bar {\n";
    html += "      display: flex;\n";
    html += "      justify-content: space-between;\n";
    html += "      padding: 5px 20px;\n";
    html += "      color: white;\n";
    html += "      font-size: 14px;\n";
    html += "      font-weight: 600;\n";
    html += "      height: 40px;\n";
    html += "      align-items: center;\n";
    html += "    }\n\n";
  }

  if (elementTypes.has("widget")) {
    html += "    .widget {\n";
    html += "      background-color: rgba(0, 0, 0, 0.7);\n";
    html += "      margin: 15px auto;\n";
    html += "      border-radius: 20px;\n";
    html += "      padding: 15px;\n";
    html += "      position: relative;\n";
    html += "    }\n\n";

    html += "    .grid-container {\n";
    html += "      display: grid;\n";
    html += "      grid-template-columns: repeat(8, 1fr);\n";
    html += "      grid-template-rows: repeat(4, 1fr);\n";
    html += "      gap: 4px;\n";
    html += "      height: 100%;\n";
    html += "    }\n\n";

    html += "    .grid-item {\n";
    html += "      border-radius: 3px;\n";
    html += "    }\n\n";

    html += "    .widget-label {\n";
    html += "      position: absolute;\n";
    html += "      bottom: 10px;\n";
    html += "      left: 0;\n";
    html += "      right: 0;\n";
    html += "      text-align: center;\n";
    html += "      color: white;\n";
    html += "      font-size: 12px;\n";
    html += "    }\n\n";
  }

  if (elementTypes.has("searchBar")) {
    html += "    .search-bar {\n";
    html += "      background-color: rgba(255, 255, 255, 0.3);\n";
    html += "      margin: 0 auto;\n";
    html += "      border-radius: 20px;\n";
    html += "      display: flex;\n";
    html += "      align-items: center;\n";
    html += "      justify-content: center;\n";
    html += "      color: white;\n";
    html += "      font-size: 14px;\n";
    html += "      padding: 10px;\n";
    html += "    }\n\n";
  }

  if (elementTypes.has("dock") || elementTypes.has("navbar")) {
    html += "    .dock {\n";
    html += "      position: absolute;\n";
    html += "      bottom: 30px;\n";
    html += "      left: 50%;\n";
    html += "      transform: translateX(-50%);\n";
    html += "      background-color: rgba(255, 255, 255, 0.3);\n";
    html += "      border-radius: 20px;\n";
    html += "      display: flex;\n";
    html += "      justify-content: space-around;\n";
    html += "      align-items: center;\n";
    html += "      padding: 10px;\n";
    html += "    }\n\n";
  }

  if (elementTypes.has("appIcon")) {
    html += "    .app-icon {\n";
    html += "      width: 60px;\n";
    html += "      height: 60px;\n";
    html += "      border-radius: 15px;\n";
    html += "      display: flex;\n";
    html += "      justify-content: center;\n";
    html += "      align-items: center;\n";
    html += "      color: white;\n";
    html += "      font-weight: bold;\n";
    html += "    }\n\n";
  }

  html += "    .notch {\n";
  html += "      position: absolute;\n";
  html += "      top: 0;\n";
  html += "      left: 50%;\n";
  html += "      transform: translateX(-50%);\n";
  html += "      width: 150px;\n";
  html += "      height: 30px;\n";
  html += "      background-color: #000;\n";
  html += "      border-bottom-left-radius: 15px;\n";
  html += "      border-bottom-right-radius: 15px;\n";
  html += "      z-index: 10;\n";
  html += "    }\n";

  html += "  </style>\n";
  html += "</head>\n<body>\n";

  html += '  <div class="device">\n';
  html += '    <div class="notch"></div>\n';

  const statusBar = allElements.find((el) => el.type === "statusBar");
  if (statusBar) {
    html += '    <div class="status-bar">\n';
    html += '      <div class="time">8:08</div>\n';
    html += '      <div class="status-right">\n';
    html += "        <span>●●●●</span>\n";
    html += "        <span>📶</span>\n";
    html += "        <span>🔋</span>\n";
    html += "      </div>\n";
    html += "    </div>\n\n";
  }

  const widget = allElements.find((el) => el.type === "widget");
  if (widget) {
    html += '    <div class="widget" style="width: 280px; height: 150px;">\n';
    html += '      <div class="grid-container">\n';
    html +=
      "        <!-- Colorful grid items will be generated via JavaScript -->\n";
    html += "      </div>\n";
    html += '      <div class="widget-label">FlipWig</div>\n';
    html += "    </div>\n\n";
  }

  const searchBar = allElements.find((el) => el.type === "searchBar");
  if (searchBar) {
    const topPosition = (searchBar.y / imageHeight) * 100;
    html += `    <div class="search-bar" style="width: 200px; height: 40px; margin-top: ${Math.round(
      topPosition
    )}vh;">\n`;
    html += "      <span>🔍 Search</span>\n";
    html += "    </div>\n\n";
  } else {
    html +=
      '    <div class="search-bar" style="width: 200px; height: 40px; margin-top: 60vh;">\n';
    html += "      <span>🔍 Search</span>\n";
    html += "    </div>\n\n";
  }
  const dock = allElements.find(
    (el) => el.type === "dock" || el.type === "navbar"
  );
  if (dock) {
    html += '    <div class="dock" style="width: 240px; height: 70px;">\n';

    const appIcons = allElements.filter((el) => el.type === "appIcon");
    if (appIcons.length > 0) {
      for (const icon of appIcons.slice(0, 3)) {
        html += `      <div class="app-icon" style="background-color: ${
          icon.color || "#007aff"
        };">\n`;

        if (appIcons.indexOf(icon) === 0) {
          html += "        🧭\n";
        } else if (appIcons.indexOf(icon) === 1) {
          html += "        💬\n";
        } else {
          html +=
            '        <div style="width: 40px; height: 40px; background-color: #fff8f0; border-radius: 50%; display: flex; justify-content: center; align-items: center;">\n';
          html += '          <div style="font-size: 16px;">🥰</div>\n';
          html += "        </div>\n";
        }

        html += "      </div>\n";
      }
    } else {
      html +=
        '      <div class="app-icon" style="background: linear-gradient(135deg, #5ac8fa, #007aff);">🧭</div>\n';
      html +=
        '      <div class="app-icon" style="background: white;">💬</div>\n';
      html +=
        '      <div class="app-icon" style="background: linear-gradient(135deg, #ff9500, #ff2d55);">\n';
      html +=
        '        <div style="width: 40px; height: 40px; background-color: #fff8f0; border-radius: 50%; display: flex; justify-content: center; align-items: center;">\n';
      html += '          <div style="font-size: 16px;">🥰</div>\n';
      html += "        </div>\n";
      html += "      </div>\n";
    }

    html += "    </div>\n";
  }

  html += "  </div>\n\n";

  html += "  <script>\n";
  html += '    document.addEventListener("DOMContentLoaded", () => {\n';
  html +=
    '      const gridContainer = document.querySelector(".grid-container");\n';
  html += "      if (gridContainer) {\n";
  html += "        const colors = [\n";
  html += '          "#5856d6", "#ff2d55", "#5ac8fa", "#ff9500", \n';
  html += '          "#ffcc00", "#34c759", "#007aff", "#af52de"\n';
  html += "        ];\n";
  html += "        \n";
  html += "        for (let i = 0; i < 32; i++) {\n";
  html += "          const shouldShow = Math.random() > 0.3;\n";
  html += "          if (shouldShow) {\n";
  html += '            const item = document.createElement("div");\n';
  html += '            item.className = "grid-item";\n';
  html +=
    "            item.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];\n";
  html += "            gridContainer.appendChild(item);\n";
  html += "          } else {\n";
  html += '            const item = document.createElement("div");\n';
  html += '            item.className = "grid-item";\n';
  html += "            gridContainer.appendChild(item);\n";
  html += "          }\n";
  html += "        }\n";
  html += "      }\n";
  html += "    });\n";
  html += "  </script>\n";

  html += "</body>\n</html>";

  return html;
};
export const generateReactCodeFromVisualElements = (
  elements: UIElement[],
  imageWidth: number,
  imageHeight: number
): string => {
  if (!elements || elements.length === 0) {
    return "";
  }

  let reactCode = 'import React from "react";\n\n';
  reactCode += "const GeneratedUI = () => {\n";
  reactCode += "  return (\n";

  reactCode += generateReactElementCode(elements, 2, imageWidth, imageHeight);

  reactCode += "  );\n";
  reactCode += "};\n\n";
  reactCode += "export default GeneratedUI;";

  return reactCode;
};
const generateReactElementCode = (
  elements: UIElement[],
  indent: number,
  imageWidth: number,
  imageHeight: number
): string => {
  if (!elements || elements.length === 0) return "";

  const indentStr = " ".repeat(indent);
  let code = "";
  if (elements.length > 1) {
    code += `${indentStr}<div className="w-full">\n`;
    const childIndent = indent + 2;
    const childIndentStr = " ".repeat(childIndent);

    for (const element of elements) {
      const relWidth = Math.round((element.width / imageWidth) * 100);

      switch (element.type) {
        case "button":
          code += `${childIndentStr}<button className="px-4 py-2 bg-blue-500 text-white rounded">${
            element.text || "Button"
          }</button>\n`;
          break;

        case "input":
          code += `${childIndentStr}<input type="text" className="border rounded px-3 py-2 w-full" placeholder="${
            element.text || "Enter text..."
          }" />\n`;
          break;

        case "navbar":
          code += `${childIndentStr}<nav className="w-full bg-gray-800 text-white p-4">\n`;
          code += `${childIndentStr}  <div className="container mx-auto flex justify-between items-center">\n`;
          code += `${childIndentStr}    <div className="text-xl font-bold">${
            element.text || "Brand"
          }</div>\n`;
          code += `${childIndentStr}    <div className="flex space-x-4">\n`;
          code += `${childIndentStr}      <a href="#" className="hover:text-gray-300">Home</a>\n`;
          code += `${childIndentStr}      <a href="#" className="hover:text-gray-300">About</a>\n`;
          code += `${childIndentStr}      <a href="#" className="hover:text-gray-300">Contact</a>\n`;
          code += `${childIndentStr}    </div>\n`;
          code += `${childIndentStr}  </div>\n`;
          code += `${childIndentStr}</nav>\n`;
          break;

        case "circle":
          code += `${childIndentStr}<div className="rounded-full bg-gray-200 w-${Math.min(
            relWidth,
            32
          )} h-${Math.min(relWidth, 32)} flex items-center justify-center">${
            element.text || ""
          }</div>\n`;
          break;

        case "container":
        default:
          let containerClass = "p-4 ";

          if (element.y < imageHeight * 0.2) {
            containerClass += "bg-gray-100 ";
          } else if (element.y > imageHeight * 0.7) {
            containerClass += "bg-gray-200 ";
          }

          code += `${childIndentStr}<div className="${containerClass}w-full">\n`;
          if (element.text) {
            code += `${childIndentStr}  <p>{${JSON.stringify(
              element.text
            )}}</p>\n`;
          }

          if (element.children && element.children.length > 0) {
            code += generateReactElementCode(
              element.children,
              childIndent + 2,
              imageWidth,
              imageHeight
            );
          }

          code += `${childIndentStr}</div>\n`;
          break;
      }
    }

    code += `${indentStr}</div>\n`;
  } else if (elements.length === 1) {
    const element = elements[0];
    const relWidth = Math.round((element.width / imageWidth) * 100);

    switch (element.type) {
      case "button":
        code += `${indentStr}<button className="px-4 py-2 bg-blue-500 text-white rounded">${
          element.text || "Button"
        }</button>\n`;
        break;

      case "input":
        code += `${indentStr}<input type="text" className="border rounded px-3 py-2 w-full" placeholder="${
          element.text || "Enter text..."
        }" />\n`;
        break;

      case "navbar":
        code += `${indentStr}<nav className="w-full bg-gray-800 text-white p-4">\n`;
        code += `${indentStr}  <div className="container mx-auto flex justify-between items-center">\n`;
        code += `${indentStr}    <div className="text-xl font-bold">${
          element.text || "Brand"
        }</div>\n`;
        code += `${indentStr}    <div className="flex space-x-4">\n`;
        code += `${indentStr}      <a href="#" className="hover:text-gray-300">Home</a>\n`;
        code += `${indentStr}      <a href="#" className="hover:text-gray-300">About</a>\n`;
        code += `${indentStr}      <a href="#" className="hover:text-gray-300">Contact</a>\n`;
        code += `${indentStr}    </div>\n`;
        code += `${indentStr}  </div>\n`;
        code += `${indentStr}</nav>\n`;
        break;

      case "circle":
        code += `${indentStr}<div className="rounded-full bg-gray-200 w-${Math.min(
          relWidth,
          32
        )} h-${Math.min(relWidth, 32)} flex items-center justify-center">${
          element.text || ""
        }</div>\n`;
        break;

      case "container":
      default:
        let containerClass = "p-4 ";

        if (element.y < imageHeight * 0.2) {
          containerClass += "bg-gray-100 ";
        } else if (element.y > imageHeight * 0.7) {
          containerClass += "bg-gray-200 ";
        }

        code += `${indentStr}<div className="${containerClass}w-full">\n`;
        if (element.text) {
          code += `${indentStr}  <p>{${JSON.stringify(element.text)}}</p>\n`;
        }

        if (element.children && element.children.length > 0) {
          code += generateReactElementCode(
            element.children,
            indent + 2,
            imageWidth,
            imageHeight
          );
        }

        code += `${indentStr}</div>\n`;
        break;
    }
  }

  return code;
};

export const generateCompleteReactApp = (
  elements: UIElement[],
  imageWidth: number,
  imageHeight: number
): string => {
  if (!elements || elements.length === 0) {
    return "";
  }

  let appCode = 'import React, { useState } from "react";\n';
  appCode += 'import "./App.css";\n\n';

  const formElements = findFormElements(elements);
  const hasForm = formElements.length > 0;

  if (hasForm) {
    appCode += "const App = () => {\n";

    formElements.forEach((element, index) => {
      const stateName = `${element.type}${index}`;
      appCode += `  const [${stateName}, set${
        stateName.charAt(0).toUpperCase() + stateName.slice(1)
      }] = useState("");\n`;
    });

    appCode += "\n";
    appCode += "  const handleSubmit = (e) => {\n";
    appCode += "    e.preventDefault();\n";
    appCode += '    console.log("Form submitted with values:", {\n';

    formElements.forEach((element, index) => {
      const stateName = `${element.type}${index}`;
      appCode += `      ${stateName},\n`;
    });

    appCode += "    });\n";
    appCode += "  };\n\n";
  } else {
    appCode += "const App = () => {\n";
  }

  appCode += "  return (\n";

  if (hasForm) {
    appCode +=
      '    <form onSubmit={handleSubmit} className="max-w-4xl mx-auto p-4">\n';
    const wrappedCode = generateReactElementsWithState(
      elements,
      3,
      imageWidth,
      imageHeight,
      formElements
    );
    appCode += wrappedCode;

    if (!hasSubmitButton(elements)) {
      appCode +=
        '      <button type="submit" className="mt-4 px-4 py-2 bg-blue-500 text-white rounded">Submit</button>\n';
    }

    appCode += "    </form>\n";
  } else {
    appCode += '    <div className="max-w-4xl mx-auto p-4">\n';
    appCode += generateReactElementCode(elements, 3, imageWidth, imageHeight);
    appCode += "    </div>\n";
  }

  appCode += "  );\n";
  appCode += "};\n\n";
  appCode += "export default App;\n";

  return appCode;
};

const findFormElements = (elements: UIElement[]): UIElement[] => {
  const formElements: UIElement[] = [];

  const searchElements = (elems: UIElement[]) => {
    for (const elem of elems) {
      if (elem.type === "input") {
        formElements.push(elem);
      }

      if (elem.children && elem.children.length > 0) {
        searchElements(elem.children);
      }
    }
  };

  searchElements(elements);
  return formElements;
};

const hasSubmitButton = (elements: UIElement[]): boolean => {
  let found = false;

  const searchElements = (elems: UIElement[]) => {
    for (const elem of elems) {
      if (
        elem.type === "button" &&
        elem.text &&
        (elem.text.toLowerCase().includes("submit") ||
          elem.text.toLowerCase().includes("send") ||
          elem.text.toLowerCase().includes("save"))
      ) {
        found = true;
        return;
      }

      if (elem.children && elem.children.length > 0) {
        searchElements(elem.children);
      }
    }
  };

  searchElements(elements);
  return found;
};

const generateReactElementsWithState = (
  elements: UIElement[],
  indent: number,
  imageWidth: number,
  imageHeight: number,
  formElements: UIElement[]
): string => {
  if (!elements || elements.length === 0) return "";

  const indentStr = " ".repeat(indent);
  let code = "";

  for (const element of elements) {
    const relWidth = Math.round((element.width / imageWidth) * 100);

    switch (element.type) {
      case "button":
        if (
          element.text &&
          (element.text.toLowerCase().includes("submit") ||
            element.text.toLowerCase().includes("send") ||
            element.text.toLowerCase().includes("save"))
        ) {
          code += `${indentStr}<button type="submit" className="px-4 py-2 bg-blue-500 text-white rounded">${element.text}</button>\n`;
        } else {
          code += `${indentStr}<button type="button" className="px-4 py-2 bg-blue-500 text-white rounded">${
            element.text || "Button"
          }</button>\n`;
        }
        break;

      case "input":
        const formIndex = formElements.findIndex((e) => e === element);
        if (formIndex !== -1) {
          const stateName = `${element.type}${formIndex}`;
          code += `${indentStr}<input 
  type="text" 
  className="border rounded px-3 py-2 w-full" 
  placeholder="${element.text || "Enter text..."}"
  value={${stateName}}
  onChange={(e) => set${
    stateName.charAt(0).toUpperCase() + stateName.slice(1)
  }(e.target.value)}
/>\n`;
        } else {
          code += `${indentStr}<input type="text" className="border rounded px-3 py-2 w-full" placeholder="${
            element.text || "Enter text..."
          }" />\n`;
        }
        break;

      case "navbar":
        code += `${indentStr}<nav className="w-full bg-gray-800 text-white p-4">\n`;
        code += `${indentStr}  <div className="container mx-auto flex justify-between items-center">\n`;
        code += `${indentStr}    <div className="text-xl font-bold">${
          element.text || "Brand"
        }</div>\n`;
        code += `${indentStr}    <div className="flex space-x-4">\n`;
        code += `${indentStr}      <a href="#" className="hover:text-gray-300">Home</a>\n`;
        code += `${indentStr}      <a href="#" className="hover:text-gray-300">About</a>\n`;
        code += `${indentStr}      <a href="#" className="hover:text-gray-300">Contact</a>\n`;
        code += `${indentStr}    </div>\n`;
        code += `${indentStr}  </div>\n`;
        code += `${indentStr}</nav>\n`;
        break;

      case "circle":
        code += `${indentStr}<div className="rounded-full bg-gray-200 w-${Math.min(
          relWidth,
          32
        )} h-${Math.min(relWidth, 32)} flex items-center justify-center">${
          element.text || ""
        }</div>\n`;
        break;

      case "container":
      default:
        let containerClass = "p-4 ";
        if (element.y < imageHeight * 0.2) {
          containerClass += "bg-gray-100 ";
        } else if (element.y > imageHeight * 0.7) {
          containerClass += "bg-gray-200 ";
        }

        code += `${indentStr}<div className="${containerClass}w-full">\n`;
        if (element.text) {
          code += `${indentStr}  <p>{${JSON.stringify(element.text)}}</p>\n`;
        }
        if (element.children && element.children.length > 0) {
          code += generateReactElementsWithState(
            element.children,
            indent + 2,
            imageWidth,
            imageHeight,
            formElements
          );
        }

        code += `${indentStr}</div>\n`;
        break;
    }
  }

  return code;
};

export const generateNextJsApp = (
  elements: UIElement[],
  imageWidth: number,
  imageHeight: number
): Record<string, string> => {
  const files: Record<string, string> = {};
  let pageCode = 'import React from "react";\n';
  pageCode += 'import GeneratedUI from "../components/GeneratedUI";\n\n';
  pageCode += "export default function Home() {\n";
  pageCode += "  return (\n";
  pageCode += '    <main className="min-h-screen">\n';
  pageCode += "      <GeneratedUI />\n";
  pageCode += "    </main>\n";
  pageCode += "  );\n";
  pageCode += "}\n";

  files["app/page.tsx"] = pageCode;
  let layoutCode = 'import "../styles/globals.css";\n';
  layoutCode += "\n";
  layoutCode += "export const metadata = {\n";
  layoutCode += '  title: "Generated UI",\n';
  layoutCode += '  description: "UI generated from image",\n';
  layoutCode += "};\n\n";
  layoutCode += "export default function RootLayout({ children }) {\n";
  layoutCode += "  return (\n";
  layoutCode += '    <html lang="en">\n';
  layoutCode += "      <body>{children}</body>\n";
  layoutCode += "    </html>\n";
  layoutCode += "  );\n";
  layoutCode += "}\n";

  files["app/layout.tsx"] = layoutCode;
  files["components/GeneratedUI.tsx"] = generateReactCodeFromVisualElements(
    elements,
    imageWidth,
    imageHeight
  );
  let tailwindConfig = "module.exports = {\n";
  tailwindConfig += "  content: [\n";
  tailwindConfig += '    "./app/**/*.{js,ts,jsx,tsx}",\n';
  tailwindConfig += '    "./pages/**/*.{js,ts,jsx,tsx}",\n';
  tailwindConfig += '    "./components/**/*.{js,ts,jsx,tsx}",\n';
  tailwindConfig += "  ],\n";
  tailwindConfig += "  theme: {\n";
  tailwindConfig += "    extend: {},\n";
  tailwindConfig += "  },\n";
  tailwindConfig += "  plugins: [],\n";
  tailwindConfig += "};\n";

  files["tailwind.config.js"] = tailwindConfig;

  let globalCss = "@tailwind base;\n";
  globalCss += "@tailwind components;\n";
  globalCss += "@tailwind utilities;\n";

  files["styles/globals.css"] = globalCss;

  return files;
};

export const generateComponentLibrary = (
  elements: UIElement[]
): Record<string, string> => {
  const components: Record<string, string> = {};
  const processedTypes = new Set<string>();

  const processElements = (elems: UIElement[]) => {
    for (const elem of elems) {
      if (!processedTypes.has(elem.type)) {
        processedTypes.add(elem.type);

        switch (elem.type) {
          case "button":
            components["Button.tsx"] = generateButtonComponent();
            break;
          case "input":
            components["Input.tsx"] = generateInputComponent();
            break;
          case "navbar":
            components["Navbar.tsx"] = generateNavbarComponent();
            break;
          case "container":
            components["Container.tsx"] = generateContainerComponent();
            break;
          case "circle":
            components["Circle.tsx"] = generateCircleComponent();
            break;
        }
      }

      if (elem.children && elem.children.length > 0) {
        processElements(elem.children);
      }
    }
  };

  processElements(elements);

  if (Object.keys(components).length > 0) {
    let indexFile = "";
    Object.keys(components).forEach((filename) => {
      const componentName = filename.replace(".tsx", "");
      indexFile += `export { default as ${componentName} } from './${componentName}';\n`;
    });

    components["index.ts"] = indexFile;
  }

  return components;
};

const generateButtonComponent = (): string => {
  return `import React from 'react';

interface ButtonProps {
  text?: string;
  onClick?: () => void;
  variant?: 'primary' | 'secondary' | 'outline';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const Button: React.FC<ButtonProps> = ({
  text = 'Button',
  onClick,
  variant = 'primary',
  size = 'md',
  className = '',
}) => {
  const baseStyle = 'font-medium rounded focus:outline-none transition-colors';
  
  const variantStyles = {
    primary: 'bg-blue-500 text-white hover:bg-blue-600',
    secondary: 'bg-gray-500 text-white hover:bg-gray-600',
    outline: 'bg-transparent text-blue-500 border border-blue-500 hover:bg-blue-50',
  };
  
  const sizeStyles = {
    sm: 'px-2 py-1 text-sm',
    md: 'px-4 py-2',
    lg: 'px-6 py-3 text-lg',
  };
  
  const combinedClassName = \`\${baseStyle} \${variantStyles[variant]} \${sizeStyles[size]} \${className}\`;
  
  return (
    <button
      onClick={onClick}
      className={combinedClassName}
    >
      {text}
    </button>
  );
};

export default Button;`;
};

const generateInputComponent = (): string => {
  return `import React from 'react';

interface InputProps {
  placeholder?: string;
  value?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  type?: string;
  label?: string;
  error?: string;
  className?: string;
}

const Input: React.FC<InputProps> = ({
  placeholder = 'Enter text...',
  value,
  onChange,
  type = 'text',
  label,
  error,
  className = '',
}) => {
  const baseStyle = 'w-full border rounded px-3 py-2 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500';
  const errorStyle = error ? 'border-red-500' : '';
  
  return (
    <div className="w-full">
      {label && (
        <label className="block text-gray-700 text-sm font-medium mb-1">
          {label}
        </label>
      )}
      <input
        type={type}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        className={\`\${baseStyle} \${errorStyle} \${className}\`}
      />
      {error && (
        <p className="mt-1 text-sm text-red-500">{error}</p>
      )}
    </div>
  );
};

export default Input;`;
};

const generateNavbarComponent = (): string => {
  return `import React from 'react';

interface NavLink {
  text: string;
  href: string;
}

interface NavbarProps {
  brand?: string;
  links?: NavLink[];
  className?: string;
}

const Navbar: React.FC<NavbarProps> = ({
  brand = 'Brand',
  links = [
    { text: 'Home', href: '#' },
    { text: 'About', href: '#' },
    { text: 'Contact', href: '#' },
  ],
  className = '',
}) => {
  const [isMenuOpen, setIsMenuOpen] = React.useState(false);
  
  return (
    <nav className={\`w-full bg-gray-800 text-white p-4 \${className}\`}>
      <div className="container mx-auto flex flex-col md:flex-row justify-between items-center">
        <div className="flex justify-between items-center w-full md:w-auto">
          <div className="text-xl font-bold">{brand}</div>
          <button
            className="md:hidden p-2"
            onClick={() => setIsMenuOpen(!isMenuOpen)}
          >
            <svg
              className="w-6 h-6"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d={isMenuOpen ? "M6 18L18 6M6 6l12 12" : "M4 6h16M4 12h16M4 18h16"}
              />
            </svg>
          </button>
        </div>
        
        <div className={\`\${isMenuOpen ? 'block' : 'hidden'} md:block w-full md:w-auto mt-4 md:mt-0\`}>
          <div className="flex flex-col md:flex-row md:space-x-4 space-y-2 md:space-y-0">
            {links.map((link, index) => (
              <a 
                key={index} 
                href={link.href} 
                className="hover:text-gray-300"
              >
                {link.text}
              </a>
            ))}
          </div>
        </div>
      </div>
    </nav>
  );
};

export default Navbar;`;
};

const generateContainerComponent = (): string => {
  return `import React from 'react';

interface ContainerProps {
  children: React.ReactNode;
  className?: string;
  variant?: 'default' | 'card' | 'section';
}

const Container: React.FC<ContainerProps> = ({
  children,
  className = '',
  variant = 'default',
}) => {
  const variantStyles = {
    default: 'p-4',
    card: 'p-6 bg-white rounded-lg shadow-md',
    section: 'py-12 px-4',
  };
  
  return (
    <div className={\`\${variantStyles[variant]} \${className}\`}>
      {children}
    </div>
  );
};

export default Container;`;
};

const generateCircleComponent = (): string => {
  return `import React from 'react';

interface CircleProps {
  size?: 'sm' | 'md' | 'lg';
  color?: string;
  children?: React.ReactNode;
  className?: string;
}

const Circle: React.FC<CircleProps> = ({
  size = 'md',
  color = 'bg-gray-200',
  children,
  className = '',
}) => {
  const sizeStyles = {
    sm: 'w-8 h-8',
    md: 'w-12 h-12',
    lg: 'w-16 h-16',
  };
  
  return (
    <div 
      className={\`rounded-full \${color} \${sizeStyles[size]} flex items-center justify-center \${className}\`}
    >
      {children}
    </div>
  );
};

export default Circle;`;
};
