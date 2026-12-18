// Keys are shared with the Orbis site and the ?lang= links in the READMEs.
export const locales = {
  'zh-CN': {
    name:'简体中文', short:'简体', language:'切换语言', title:'连接器开发手册', brand:'开发手册',
    menu:'目录', find:'搜索章节', search:'搜索章节或关键词', empty:'没有匹配的章节', theme:'切换明暗主题',
    action:'复制 AI 开发提示词', copy:'复制', copied:'已复制', ready:'已复制！可直接粘贴给 AI', manual:'已选中，请手动复制',
    overview:'概览 · README', groups:['入门','开发教程','参考资料'], ai:'AI 辅助开发', types:'类型契约',
    instructions:'复制提示词，填入来源信息并附上脱敏样本。', prompt:'系统与任务提示词',
    index:'文档索引', full:'完整上下文与八种模板', catalog:'订阅索引', chapters:'章节', links:'入口',
    summary:'用公开 HTTPS 来源和 Orbis 0.1 沙箱开发书籍、漫画、视频与音频连接器。',
    ebook:'整本 EPUB/TXT', library:'我的书库', examples:'以下为离线参考模板，示例域名没有线上服务。仅采用与你的媒体类型匹配的一组。'
  },
  'zh-TW': {
    name:'繁體中文', short:'繁體', language:'切換語言', title:'連接器開發手冊', brand:'開發手冊',
    menu:'目錄', find:'搜尋章節', search:'搜尋章節或關鍵字', empty:'找不到符合的章節', theme:'切換深色或淺色模式',
    action:'複製 AI 開發提示詞', copy:'複製', copied:'已複製', ready:'已複製，可直接貼給 AI', manual:'已選取，請手動複製',
    overview:'概覽 · README', groups:['入門','開發教學','參考資料'], ai:'AI 輔助開發', types:'型別契約',
    instructions:'複製提示詞，填入來源資訊並附上去識別化的樣本。', prompt:'系統與任務提示詞',
    index:'文件索引', full:'完整參考資料與八種範本', catalog:'訂閱索引', chapters:'章節', links:'快速連結',
    summary:'使用公開的 HTTPS 來源與 Orbis 0.1 沙箱開發書籍、漫畫、影片和音訊連接器。',
    ebook:'整本 EPUB/TXT', library:'我的書庫', examples:'以下為離線參考範本，範例網域沒有線上服務。請選用符合媒體類型的一組。'
  },
  en: {
    name:'English', short:'EN', language:'Language', title:'Connector Developer Notebook', brand:'Developer Notebook',
    menu:'Index', find:'Search', search:'Search chapters or keywords', empty:'No matching chapters', theme:'Switch color theme',
    action:'Copy AI prompt', copy:'Copy', copied:'Copied', ready:'Prompt copied. Paste it into your AI chat.', manual:'Text selected. Copy it manually.',
    overview:'Overview · README', groups:['Getting started','Tutorial','Reference'], ai:'Develop with AI', types:'Type definitions',
    instructions:'Copy the prompt, enter the source details and attach sanitized samples.', prompt:'System and task prompt',
    index:'Documentation index', full:'Full context and eight templates', catalog:'Subscription index', chapters:'Chapters', links:'Quick links',
    summary:'Build book, comic, video and audio connectors for public HTTPS origins in the Orbis 0.1 sandbox.',
    ebook:'Whole-book EPUB/TXT', library:'My library', examples:'These offline templates use example domains with no live service. Use only the pair that matches your media type.'
  },
  ja: {
    name:'日本語', short:'日本語', language:'言語を選択', title:'コネクター開発者ノート', brand:'開発者ノート',
    menu:'目次', find:'章を検索', search:'章やキーワードを検索', empty:'該当する章はありません', theme:'表示テーマを切り替える',
    action:'AI プロンプトをコピー', copy:'コピー', copied:'コピーしました', ready:'コピーしました。AI に貼り付けてください', manual:'選択したテキストを手動でコピーしてください',
    overview:'概要 · README', groups:['はじめに','チュートリアル','リファレンス'], ai:'AI を使った開発', types:'型定義',
    instructions:'プロンプトをコピーし、接続先の情報と機密情報を除いたサンプルを追加します。', prompt:'システムとタスクのプロンプト',
    index:'ドキュメント索引', full:'詳細資料と 8 種類のテンプレート', catalog:'購読インデックス', chapters:'章一覧', links:'クイックリンク',
    summary:'Orbis 0.1 のサンドボックスで、公開 HTTPS サイトの書籍・漫画・映像・音声を扱うコネクターを開発します。',
    ebook:'1 冊分の EPUB/TXT', library:'私の書庫', examples:'以下はオフライン用の例です。サンプルドメインに実際のサービスはありません。対象のメディアに合う 1 組だけを使ってください。'
  },
  ko: {
    name:'한국어', short:'한국어', language:'언어 선택', title:'커넥터 개발자 노트', brand:'개발자 노트',
    menu:'목차', find:'검색', search:'장 또는 키워드 검색', empty:'일치하는 장이 없습니다', theme:'화면 테마 전환',
    action:'AI 프롬프트 복사', copy:'복사', copied:'복사했습니다', ready:'프롬프트를 복사했습니다. AI에 붙여넣으세요.', manual:'선택한 텍스트를 직접 복사하세요.',
    overview:'개요 · README', groups:['시작하기','개발 가이드','참고 자료'], ai:'AI로 개발하기', types:'타입 정의',
    instructions:'프롬프트를 복사하고 소스 정보를 입력한 뒤 민감 정보를 제거한 예제를 첨부하세요.', prompt:'시스템 및 작업 프롬프트',
    index:'문서 색인', full:'전체 참고 자료와 템플릿 8종', catalog:'구독 색인', chapters:'장 목록', links:'바로 가기',
    summary:'Orbis 0.1 샌드박스에서 공개 HTTPS 소스를 이용하는 도서, 만화, 동영상, 오디오 커넥터를 만듭니다.',
    ebook:'한 권 단위 EPUB/TXT', library:'내 서재', examples:'아래는 오프라인 참고용 템플릿입니다. 예제 도메인에는 실제 서비스가 없습니다. 미디어 유형에 맞는 한 쌍만 사용하세요.'
  }
};
