在 macOS 上，Ollama 作為應用程式運行。請按照以下步驟配置：                                                           
                                                                                                                      
  方法 1: 使用 launchctl 設定環境變數                                                                                  
  launchctl setenv OLLAMA_ORIGINS 'chrome-extension://*'                                                               
                                                                                                                      
  方法 2: 關閉 Ollama 應用程式並手動啟動                                                                               
  1. 在 Dock 或活動監視器中完全退出 Ollama 應用程式                                                                    
  2. 在終端中執行：                                                                                                    
    OLLAMA_ORIGINS='chrome-extension://*' /Applications/Ollama.app/Contents/Resources/ollama serve                    
                                                                                                                      
  方法 3: 創建啟動配置文件                                                                                             
  mkdir -p ~/.ollama                                                                                                   
  echo 'OLLAMA_ORIGINS=chrome-extension://*' > ~/.ollama/config 