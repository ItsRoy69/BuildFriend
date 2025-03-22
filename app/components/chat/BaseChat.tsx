import type { Message } from 'ai';
import React, { type RefCallback, useState, useRef } from 'react';
import { ClientOnly } from 'remix-utils/client-only';
import { Menu } from '~/components/sidebar/Menu.client';
import { IconButton } from '~/components/ui/IconButton';
import { Workbench } from '~/components/workbench/Workbench.client';
import { classNames } from '~/utils/classNames';
import { Messages } from './Messages.client';
import { SendButton } from './SendButton.client';
import { Paperclip } from 'lucide-react';
import {
  extractTextFromImage,
  extractVisualElements,
  generateCodeFromVisualElements,
  generateReactCodeFromVisualElements
} from '~/utils/imageProcessing';

import styles from './BaseChat.module.scss';

interface BaseChatProps {
  textareaRef?: React.RefObject<HTMLTextAreaElement> | undefined;
  messageRef?: RefCallback<HTMLDivElement> | undefined;
  scrollRef?: RefCallback<HTMLDivElement> | undefined;
  showChat?: boolean;
  chatStarted?: boolean;
  isStreaming?: boolean;
  messages?: Message[];
  enhancingPrompt?: boolean;
  promptEnhanced?: boolean;
  input?: string;
  handleStop?: () => void;
  sendMessage?: (event: React.UIEvent, messageInput?: string) => void;
  handleInputChange?: (event: React.ChangeEvent<HTMLTextAreaElement>) => void;
  enhancePrompt?: () => void;
}

const EXAMPLE_PROMPTS = [
  { text: 'Build a todo app in React using Tailwind' },
  { text: 'Build a simple blog using Astro' },
  { text: 'Create a cookie consent form using Material UI' },
  { text: 'Make a space invaders game' },
  { text: 'How do I center a div?' },
];

const TEXTAREA_MIN_HEIGHT = 76;

export const BaseChat = React.forwardRef<HTMLDivElement, BaseChatProps>(
  (
    {
      textareaRef,
      messageRef,
      scrollRef,
      showChat = true,
      chatStarted = false,
      isStreaming = false,
      enhancingPrompt = false,
      promptEnhanced = false,
      messages,
      input = '',
      sendMessage,
      handleInputChange,
      enhancePrompt,
      handleStop,
    },
    ref,
  ) => {
    const TEXTAREA_MAX_HEIGHT = chatStarted ? 400 : 200;
    const [uploadedImage, setUploadedImage] = useState<File | null>(null);
    const [processingImage, setProcessingImage] = useState<boolean>(false);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
      const file = event.target.files?.[0];
      if (file) {
        setUploadedImage(file);

        const reader = new FileReader();
        reader.onload = (e) => {
          setImagePreview(e.target?.result as string);
        };
        reader.readAsDataURL(file);
      }
    };

    const handleSendMessage = async (event: React.UIEvent) => {
      let messageContent = input;

      if (uploadedImage) {
        setProcessingImage(true);

        try {
          const dimensions = await getImageDimensions(uploadedImage);

          const extractedText = await extractTextFromImage(uploadedImage);

          const visualElements = await extractVisualElements(uploadedImage);

          let generatedCode = '';

          if (visualElements && visualElements.length > 0) {
            const inputLower = input.toLowerCase();

            if (inputLower.includes('react')) {
              generatedCode = generateReactCodeFromVisualElements(
                visualElements,
                dimensions.width,
                dimensions.height
              );
            } else {
              generatedCode = generateCodeFromVisualElements(
                visualElements,
                dimensions.width,
                dimensions.height
              );
            }
          }

          if (generatedCode) {
            messageContent = input ?
              `${input}\n\nImage Analysis Result:\n\`\`\`\n${generatedCode}\n\`\`\`` :
              `Generate code based on the uploaded UI image:\n\`\`\`\n${generatedCode}\n\`\`\``;
          } else if (extractedText) {
            messageContent = input ?
              `${input}\n\nExtracted text from image:\n${extractedText}` :
              `Extracted text from uploaded image:\n${extractedText}`;
          } else {
            messageContent = input || "Please analyze this uploaded image and suggest appropriate code.";
          }
        } catch (error) {
          console.error("Error processing image:", error);
          messageContent = input || "Please analyze this uploaded image. I was unable to pre-process it.";
        } finally {
          setProcessingImage(false);
        }
      }

      sendMessage?.(event, messageContent);
      setUploadedImage(null);
      setImagePreview(null);
    };

    const getImageDimensions = (file: File): Promise<{ width: number, height: number }> => {
      return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
          resolve({ width: img.width, height: img.height });
          URL.revokeObjectURL(img.src);
        };
        img.src = URL.createObjectURL(file);
      });
    };

    return (
      <div
        ref={ref}
        className={classNames(
          styles.BaseChat,
          'relative flex h-full w-full overflow-hidden bg-bolt-elements-background-depth-1',
        )}
        data-chat-visible={showChat}
      >
        <ClientOnly>{() => <Menu />}</ClientOnly>
        <div ref={scrollRef} className="flex overflow-y-auto w-full h-full">
          <div className={classNames(styles.Chat, 'flex flex-col flex-grow min-w-[var(--chat-min-width)] h-full')}>
            {!chatStarted && (
              <div id="intro" className="mt-[26vh] max-w-chat mx-auto">
                <h1 className="text-5xl text-center font-bold text-bolt-elements-textPrimary mb-2">
                  You think
                </h1>
                <p className="mb-4 text-center text-bolt-elements-textSecondary">
                  Instantly bring concepts to life or refine your existing projects with ease.
                </p>
              </div>
            )}
            <div
              className={classNames('pt-6 px-6', {
                'h-full flex flex-col': chatStarted,
              })}
            >
              <ClientOnly>
                {() => {
                  return chatStarted ? (
                    <Messages
                      ref={messageRef}
                      className="flex flex-col w-full flex-1 max-w-chat px-4 pb-6 mx-auto z-1"
                      messages={messages}
                      isStreaming={isStreaming}
                    />
                  ) : null;
                }}
              </ClientOnly>
              <div
                className={classNames('relative w-full max-w-[500px] mx-auto z-prompt', {
                  'sticky bottom-0': chatStarted,
                })}
              >
                <div
                  className={classNames(
                    'shadow-sm border border-bolt-elements-borderColor bg-bolt-elements-prompt-background backdrop-filter backdrop-blur-[8px] rounded-lg overflow-hidden',
                  )}
                >
                  {imagePreview && (
                    <div className="px-4 pt-4">
                      <div className="relative rounded-lg overflow-hidden" style={{ maxHeight: '200px' }}>
                        <img
                          src={imagePreview}
                          alt="Preview"
                          className="w-full object-contain"
                          style={{ maxHeight: '200px' }}
                        />
                        <button
                          className="absolute top-2 right-2 bg-gray-800 bg-opacity-70 text-white rounded-full p-1"
                          onClick={() => {
                            setUploadedImage(null);
                            setImagePreview(null);
                          }}
                        >
                          <span className="i-lucide:x h-4 w-4"></span>
                        </button>
                      </div>
                    </div>
                  )}
                  <textarea
                    ref={textareaRef}
                    className={`w-full pl-4 pt-4 pr-16 focus:outline-none resize-none text-md text-bolt-elements-textPrimary placeholder-bolt-elements-textTertiary bg-transparent`}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        if (event.shiftKey) {
                          return;
                        }
                        event.preventDefault();
                        handleSendMessage(event);
                      }
                    }}
                    value={input}
                    onChange={(event) => {
                      handleInputChange?.(event);
                    }}
                    style={{
                      minHeight: TEXTAREA_MIN_HEIGHT,
                      maxHeight: TEXTAREA_MAX_HEIGHT,
                    }}
                    placeholder={uploadedImage ? "Add specific instructions for code generation (optional)..." : "How can BuildFriend help you today?"}
                    translate="no"
                  />
                  {uploadedImage && !imagePreview && (
                    <div className="px-4 pb-2 text-sm text-bolt-elements-textSecondary flex items-center">
                      <span className="i-lucide:image mr-2"></span>
                      <span>Image uploaded: {uploadedImage.name}</span>
                      <button
                        className="ml-2 text-bolt-elements-textTertiary hover:text-bolt-elements-textSecondary"
                        onClick={() => {
                          setUploadedImage(null);
                        }}
                      >
                        <span className="i-lucide:x"></span>
                      </button>
                    </div>
                  )}
                  <ClientOnly>
                    {() => (
                      <SendButton
                        show={(input.length > 0 || uploadedImage !== null) || isStreaming}
                        isStreaming={isStreaming || processingImage}
                        onClick={(event) => {
                          if (isStreaming) {
                            handleStop?.();
                            return;
                          }
                          if (processingImage) {
                            return;
                          }
                          handleSendMessage(event);
                        }}
                      />
                    )}
                  </ClientOnly>
                  <div className="flex justify-between text-sm p-4 pt-2">
                    <div className="flex gap-1 items-center">
                      <IconButton
                        title="Enhance prompt"
                        disabled={input.length === 0 || enhancingPrompt}
                        className={classNames({
                          'opacity-100!': enhancingPrompt,
                          'text-bolt-elements-item-contentAccent! pr-1.5 enabled:hover:bg-bolt-elements-item-backgroundAccent!':
                            promptEnhanced,
                        })}
                        onClick={() => enhancePrompt?.()}
                      >
                        {enhancingPrompt ? (
                          <>
                            <div className="i-svg-spinners:90-ring-with-bg text-bolt-elements-loader-progress text-xl"></div>
                            <div className="ml-1.5">Enhancing prompt...</div>
                          </>
                        ) : (
                          <>
                            <div className="i-bolt:stars text-xl"></div>
                            {promptEnhanced && <div className="ml-1.5">Prompt enhanced</div>}
                          </>
                        )}
                      </IconButton>

                      <IconButton
                        onClick={() => {
                          fileInputRef.current?.click();
                        }}
                        className={classNames("rounded-full", {
                          "text-bolt-elements-item-contentAccent": uploadedImage !== null,
                        })}
                        title="Upload image"
                      >
                        <Paperclip className="h-5 w-5" />
                      </IconButton>

                      <input
                        type="file"
                        ref={fileInputRef}
                        accept="image/*"
                        onChange={handleImageUpload}
                        style={{ display: 'none' }}
                      />
                    </div>
                    {input.length > 3 ? (
                      <div className="text-xs text-bolt-elements-textTertiary">
                        Use <kbd className="kdb">Shift</kbd> + <kbd className="kdb">Return</kbd> for a new line
                      </div>
                    ) : null}
                  </div>
                </div>
                <div className="bg-bolt-elements-background-depth-1 pb-6">{/* Ghost Element */}</div>
              </div>
            </div>
            {!chatStarted && (
              <div id="examples" className="relative w-full max-w-xl mx-auto mt-8 flex justify-center">
                <div className="flex flex-col space-y-2 [mask-image:linear-gradient(to_bottom,black_0%,transparent_180%)] hover:[mask-image:none]">
                  {EXAMPLE_PROMPTS.map((examplePrompt, index) => {
                    return (
                      <button
                        key={index}
                        onClick={(event) => {
                          sendMessage?.(event, examplePrompt.text);
                        }}
                        className="group flex items-center w-full gap-2 justify-center bg-transparent text-bolt-elements-textTertiary hover:text-bolt-elements-textPrimary transition-theme"
                      >
                        {examplePrompt.text}
                        <div className="i-ph:arrow-bend-down-left" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          <ClientOnly>{() => <Workbench chatStarted={chatStarted} isStreaming={isStreaming} />}</ClientOnly>
        </div>
      </div>
    );
  },
);