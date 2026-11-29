/* ==========================================================
   Janavani shared language layer.
   Load this BEFORE every other script.

   - Static text:   <span data-i18n="key">
   - Placeholder:   <textarea data-i18n-placeholder="key">
   - Aria label:    <button data-i18n-aria="key">
   - Dynamic text:  janavaniI18n.t('key', { name: 'x' })
   - React to switch: janavaniI18n.onChange(fn)
   ========================================================== */
(function () {
  const KEY = 'janavani_lang';

  const STRINGS = {
    hi: {
      'brand': 'जनवाणी',
      'skip': 'मुख्य सामग्री पर जाएँ',
      'tagline': 'सरकारी सेवाएँ, बोलकर समझें',
      'lang.toggle': 'English',
      'lang.aria': 'भाषा बदलें: English',
      'lang.changed': 'भाषा हिंदी में बदल दी गई है।',
      'ctrl.contrast': 'हाई कंट्रास्ट',
      'ctrl.tour': 'नेविगेशन डेमो',

      'nav.aria': 'मुख्य मेनू',
      'nav.home': 'होम',
      'nav.services': 'सेवाएँ',
      'nav.scan': 'दस्तावेज़ स्कैन',
      'nav.translate': 'अनुवाद',
      'nav.guide': 'कैसे उपयोग करें',
      'nav.settings': 'सेटिंग्स',

      'home.mic': 'बोलने के लिए दबाएँ',
      'home.typeLabel': 'या यहाँ लिखें',
      'home.placeholder': 'जैसे: जन्म प्रमाण पत्र कैसे बनवाएं?',
      'home.send': 'भेजें',
      'home.answer': 'उत्तर',
      'home.play': 'चलाएँ',
      'home.pause': 'रोकें',
      'home.resume': 'फिर चलाएँ',
      'home.stop': 'बंद करें',
      'home.steps': 'चरण',
      'home.prev': 'पिछला',
      'home.repeat': 'फिर से',
      'home.next': 'अगला',
      'home.docs': 'दस्तावेज़ सूची',
      'home.new': 'नई बातचीत',

      'svc.intro': 'किसी भी सेवा पर दबाएँ। उसके चरण होम पेज पर दिखेंगे।',
      'svc.start': 'शुरू करें',
      'svc.startAria': '{name} शुरू करें',
      'svc.empty': 'सेवाओं की सूची लोड नहीं हो सकी। पेज दोबारा खोलें।',

      'scan.intro': 'दस्तावेज़ की साफ़, सीधी और रोशनी वाली फोटो लें।',
      'scan.cam': 'कैमरा खोलें',
      'scan.snap': 'फोटो लें',
      'scan.uploadLabel': 'या फोटो अपलोड करें (JPG या PNG)',
      'scan.textLabel': 'पहचाना गया टेक्स्ट (सुधार सकते हैं)',
      'scan.explain': 'समझाएँ',
      'scan.blurry': 'फोटो धुंधली या अंधेरी लग रही है। रोशनी में, सीधा और पास से नई फोटो लें।',
      'scan.noOcr': 'स्कैन अभी उपलब्ध नहीं है। आप टेक्स्ट लिखकर भी पूछ सकते हैं।',
      'scan.done': 'टेक्स्ट मिल गया। इसे जाँचकर सुधार लें, फिर समझाएँ दबाएँ।',
      'scan.failed': 'फोटो से टेक्स्ट नहीं पढ़ा जा सका। नई फोटो लें या टेक्स्ट लिखें।',
      'scan.noCam': 'कैमरा उपलब्ध नहीं है। आप फोटो अपलोड कर सकते हैं या टेक्स्ट लिख सकते हैं।',
      'scan.needText': 'पहले फोटो से टेक्स्ट लें या टेक्स्ट लिखें।',
      'scan.noFields': 'पढ़ा नहीं जा सका।',
      'scan.warning': 'OCR से पढ़ा गया, गलत हो सकता है।',
      'scan.foundDoc': 'यह {name} से मिलता-जुलता दस्तावेज़ लगता है। नीचे के फ़ील्ड OCR से पढ़े गए हैं, इसलिए गलत हो सकते हैं।',
      'scan.unknownDoc': 'दस्तावेज़ का प्रकार पहचाना नहीं जा सका। नीचे के फ़ील्ड OCR से पढ़े गए हैं, इसलिए गलत हो सकते हैं।',

      'doc.birth': 'जन्म प्रमाण पत्र',
      'doc.death': 'मृत्यु प्रमाण पत्र',
      'doc.income': 'आय प्रमाण पत्र',
      'doc.caste': 'जाति प्रमाण पत्र',
      'doc.ration': 'राशन कार्ड',

      'tr.intro': 'जिस दस्तावेज़ को समझना हो, उसकी फोटो या PDF अपलोड करें। अनुवाद मशीन से होगा, इसलिए इसे आधिकारिक प्रति न मानें।',
      'tr.fileLabel': 'दस्तावेज़ चुनें (JPG, PNG या PDF, 5 MB तक)',
      'tr.btn': 'अनुवाद करें',
      'tr.source': 'मूल पाठ',
      'tr.out': 'अनुवाद',
      'tr.note': 'यह जानकारी सामान्य मार्गदर्शन के लिए है। पक्की जानकारी के लिए आधिकारिक पोर्टल देखें।',

      'guide.listen': 'सुनें',
      'guide.s1.title': '1. सवाल पूछें',
      'guide.s1.text': 'बीच का बड़ा बटन दबाकर बोलें, जैसे “जन्म प्रमाण पत्र कैसे बनवाएं?” या नीचे लिखें।',
      'guide.s1.say': 'बोलने के लिए बड़े बटन को दबाएँ। फिर अपना सवाल बोलें या नीचे लिखें।',
      'guide.s2.title': '2. कदम-दर-कदम सुनें',
      'guide.s2.text': '“अगला” कहें या अगला बटन दबाएँ। “फिर से” कहने पर वही कदम दोबारा सुनाई देगा।',
      'guide.s2.say': 'हर कदम के बाद अगला कहें या अगला बटन दबाएँ।',
      'guide.s3.title': '3. दस्तावेज़ देखें',
      'guide.s3.text': '“दस्तावेज़ सूची” से ज़रूरी कागज़ात देखें और उन्हें चेकबॉक्स से टिक करें।',
      'guide.s3.say': 'दस्तावेज़ सूची बटन से ज़रूरी कागज़ात देखें।',
      'guide.s4.title': '4. फोटो या अनुवाद',
      'guide.s4.text': 'दस्तावेज़ स्कैन में फोटो लें, या अनुवाद में फाइल अपलोड करें।',
      'guide.s4.say': 'दस्तावेज़ की फोटो लेने के लिए स्कैन पेज खोलें। अनुवाद के लिए अनुवाद पेज खोलें।',

      'set.size': 'अक्षर का आकार',
      'set.rate': 'बोलने की गति',
      'set.resetTour': 'नेविगेशन डेमो फिर से देखें',
      'set.resetPrefs': 'सेटिंग्स रीसेट करें',

      'tour.skip': 'छोड़ें',
      'tour.back': 'पीछे',
      'tour.next': 'आगे',
      'tour.start': 'शुरू करें',
      'tour.home.title': 'होम',
      'tour.home.text': 'यहाँ आप बोलकर या लिखकर सवाल पूछ सकते हैं। बीच का बड़ा बटन दबाइए।',
      'tour.services.title': 'सेवाएँ',
      'tour.services.text': 'यहाँ सभी सरकारी सेवाओं की सूची है। किसी सेवा पर दबाकर शुरू करें।',
      'tour.scan.title': 'दस्तावेज़ स्कैन',
      'tour.scan.text': 'अपने दस्तावेज़ की फोटो लें या अपलोड करें, ताकि उसका लिखा हुआ पाठ पढ़ा जा सके।',
      'tour.translate.title': 'अनुवाद',
      'tour.translate.text': 'हिंदी दस्तावेज़ को अंग्रेज़ी में समझने के लिए यहाँ फाइल अपलोड करें।',
      'tour.guide.title': 'कैसे उपयोग करें',
      'tour.guide.text': 'ऐप चलाने के आसान कदम यहाँ दिए गए हैं।',
      'tour.settings.title': 'सेटिंग्स',
      'tour.settings.text': 'अक्षर का आकार, हाई कंट्रास्ट और बोलने की गति यहाँ बदलें।',

      'footer': 'यह ऐप केवल सामान्य मार्गदर्शन देता है। यह कोई आवेदन जमा नहीं करता।',

      'msg.chooseFirst': 'पहले कोई सेवा चुनें।',
      'msg.firstStep': 'यह पहला कदम है।',
      'msg.lastStep': 'यही आखिरी कदम था। ज़रूरी दस्तावेज़ देखने के लिए दस्तावेज़ सूची दबाएँ। सटीक शुल्क और नियम आधिकारिक पोर्टल पर देखें।',
      'msg.docsIntro': 'ज़रूरी दस्तावेज़ ये हैं: ',
      'msg.docSep': '। ',
      'msg.step': 'कदम {n}: {text}',
      'msg.understood': 'आप {name} के बारे में पूछ रहे हैं।',
      'msg.which': 'आप किस सेवा के बारे में पूछ रहे हैं? {names}',
      'msg.notUnderstood': 'माफ़ कीजिए, मुझे समझ नहीं आया। आप सेवा का नाम बोल सकते हैं, जैसे जन्म प्रमाण पत्र। या अगला, पिछला, फिर से, दस्तावेज़ कह सकते हैं।',
      'msg.hello': 'नमस्ते! आप क्या जानना चाहते हैं?',

      'mic.listening': 'सुन रहा हूँ...',
      'err.noSpeech': 'मुझे ठीक से सुनाई नहीं दिया। कृपया धीरे और साफ़ बोलिए।',
      'err.denied': 'माइक्रोफ़ोन की अनुमति नहीं मिली। ब्राउज़र में माइक्रोफ़ोन की अनुमति दें, या नीचे लिखें।',
      'err.insecure': 'माइक्रोफ़ोन के लिए सुरक्षित (https) पेज चाहिए। कृपया नीचे लिखकर आगे बढ़ें।',
      'err.noMic': 'कोई माइक्रोफ़ोन नहीं मिला। कृपया लिखकर आगे बढ़ें।',
      'err.network': 'बोलकर पूछने के लिए इंटरनेट चाहिए। कनेक्शन जाँचें, या नीचे लिखें।',
      'err.lang': 'इस ब्राउज़र में यह भाषा बोलकर पूछने के लिए उपलब्ध नहीं है। नीचे लिखें।',
      'err.generic': 'बोलकर पूछना अभी काम नहीं कर रहा। कृपया लिखकर आगे बढ़ें।',
      'banner.noSR': 'इस ब्राउज़र में बोलकर पूछना उपलब्ध नहीं है। Chrome या Edge इस्तेमाल करें, या नीचे लिखें।',
      'banner.noVoice': 'इस डिवाइस पर हिंदी आवाज़ नहीं मिली, इसलिए उत्तर बोलकर नहीं सुनाए जा सकेंगे। डिवाइस की सेटिंग्स में हिंदी टेक्स्ट-टू-स्पीच आवाज़ जोड़ें।'
    },

    en: {
      'brand': 'Janavani',
      'skip': 'Skip to main content',
      'tagline': 'Government services, explained by voice',
      'lang.toggle': 'हिंदी',
      'lang.aria': 'Change language: हिंदी',
      'lang.changed': 'Language changed to English.',
      'ctrl.contrast': 'High contrast',
      'ctrl.tour': 'Navigation tour',

      'nav.aria': 'Main menu',
      'nav.home': 'Home',
      'nav.services': 'Services',
      'nav.scan': 'Scan document',
      'nav.translate': 'Translate',
      'nav.guide': 'How to use',
      'nav.settings': 'Settings',

      'home.mic': 'Tap to speak',
      'home.typeLabel': 'Or type here',
      'home.placeholder': 'e.g. How do I get a birth certificate?',
      'home.send': 'Send',
      'home.answer': 'Answer',
      'home.play': 'Play',
      'home.pause': 'Pause',
      'home.resume': 'Resume',
      'home.stop': 'Stop',
      'home.steps': 'Steps',
      'home.prev': 'Previous',
      'home.repeat': 'Repeat',
      'home.next': 'Next',
      'home.docs': 'Documents',
      'home.new': 'New conversation',

      'svc.intro': 'Tap any service. Its steps will appear on the Home page.',
      'svc.start': 'Start',
      'svc.startAria': 'Start {name}',
      'svc.empty': 'Could not load the list of services. Please reload the page.',

      'scan.intro': 'Take a clear, straight photo of the document in good light.',
      'scan.cam': 'Open camera',
      'scan.snap': 'Take photo',
      'scan.uploadLabel': 'Or upload a photo (JPG or PNG)',
      'scan.textLabel': 'Detected text (you can correct it)',
      'scan.explain': 'Explain',
      'scan.blurry': 'The photo looks blurry or dark. Take a new one in good light, straight and close.',
      'scan.noOcr': 'Scanning is not available right now. You can also type your question.',
      'scan.done': 'Text found. Please check and correct it, then press Explain.',
      'scan.failed': 'Could not read text from the photo. Take a new photo or type the text.',
      'scan.noCam': 'The camera is not available. You can upload a photo or type the text.',
      'scan.needText': 'First get text from a photo, or type it in.',
      'scan.noFields': 'Could not read it.',
      'scan.warning': 'Read by OCR, may be wrong.',
      'scan.foundDoc': 'This looks like a {name}. The fields below were read by OCR, so they may be wrong.',
      'scan.unknownDoc': 'Could not identify the type of document. The fields below were read by OCR, so they may be wrong.',

      'doc.birth': 'birth certificate',
      'doc.death': 'death certificate',
      'doc.income': 'income certificate',
      'doc.caste': 'caste certificate',
      'doc.ration': 'ration card',

      'tr.intro': 'Upload a photo or PDF of the document you want to understand. The translation is machine-generated, so do not treat it as an official copy.',
      'tr.fileLabel': 'Choose a document (JPG, PNG or PDF, up to 5 MB)',
      'tr.btn': 'Translate',
      'tr.source': 'Original text',
      'tr.out': 'Translation',
      'tr.note': 'This information is for general guidance. Check the official portal for confirmed details.',

      'guide.listen': 'Listen',
      'guide.s1.title': '1. Ask a question',
      'guide.s1.text': 'Tap the big button in the middle and speak, for example “How do I get a birth certificate?” Or type below.',
      'guide.s1.say': 'Press the big button to speak. Then say your question or type it below.',
      'guide.s2.title': '2. Listen step by step',
      'guide.s2.text': 'Say “Next” or press the Next button. Say “Repeat” to hear the same step again.',
      'guide.s2.say': 'After each step, say Next or press the Next button.',
      'guide.s3.title': '3. Check documents',
      'guide.s3.text': 'Open the Documents list to see the papers you need, and tick them off.',
      'guide.s3.say': 'Press the Documents button to see the papers you need.',
      'guide.s4.title': '4. Photo or translation',
      'guide.s4.text': 'Take a photo on the Scan page, or upload a file on the Translate page.',
      'guide.s4.say': 'Open the Scan page to take a photo of a document. Open the Translate page to translate one.',

      'set.size': 'Text size',
      'set.rate': 'Speaking speed',
      'set.resetTour': 'Replay the navigation tour',
      'set.resetPrefs': 'Reset settings',

      'tour.skip': 'Skip',
      'tour.back': 'Back',
      'tour.next': 'Next',
      'tour.start': 'Start',
      'tour.home.title': 'Home',
      'tour.home.text': 'Ask your question here by voice or by typing. Press the big button in the middle.',
      'tour.services.title': 'Services',
      'tour.services.text': 'Here is the list of all government services. Tap one to start.',
      'tour.scan.title': 'Scan document',
      'tour.scan.text': 'Take or upload a photo of your document so that its text can be read.',
      'tour.translate.title': 'Translate',
      'tour.translate.text': 'Upload a file here to understand a Hindi document in English.',
      'tour.guide.title': 'How to use',
      'tour.guide.text': 'Simple steps for using the app are given here.',
      'tour.settings.title': 'Settings',
      'tour.settings.text': 'Change text size, high contrast and speaking speed here.',

      'footer': 'This app gives general guidance only. It does not submit any application.',

      'msg.chooseFirst': 'Please choose a service first.',
      'msg.firstStep': 'This is the first step.',
      'msg.lastStep': 'That was the last step. Press Documents to see what you need. Check exact fees and rules on the official portal.',
      'msg.docsIntro': 'Required documents: ',
      'msg.docSep': '. ',
      'msg.step': 'Step {n}: {text}',
      'msg.understood': 'You are asking about the {name}.',
      'msg.which': 'Which service do you mean? {names}',
      'msg.notUnderstood': 'Sorry, I did not understand. You can say a service name, like birth certificate. Or say next, previous, repeat or documents.',
      'msg.hello': 'Hello! What would you like to know?',

      'mic.listening': 'Listening...',
      'err.noSpeech': 'I could not hear you properly. Please speak slowly and clearly.',
      'err.denied': 'Microphone permission was not given. Allow the microphone in your browser, or type below.',
      'err.insecure': 'The microphone needs a secure (https) page. Please type below instead.',
      'err.noMic': 'No microphone was found. Please type instead.',
      'err.network': 'Voice input needs an internet connection. Check your connection, or type below.',
      'err.lang': 'This browser cannot listen in this language. Please type below.',
      'err.generic': 'Voice input is not working right now. Please type instead.',
      'banner.noSR': 'Voice input is not available in this browser. Use Chrome or Edge, or type below.',
      'banner.noVoice': 'No English voice was found on this device, so answers may not be spoken aloud. Add a text-to-speech voice in your device settings.'
    }
  };

  function readStored() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }

  let lang = readStored() === 'en' ? 'en' : 'hi';
  const listeners = [];

  function t(key, vars) {
    let s = (STRINGS[lang] && STRINGS[lang][key]) || STRINGS.hi[key] || key;
    if (vars) {
      Object.keys(vars).forEach(k => { s = s.split('{' + k + '}').join(vars[k]); });
    }
    return s;
  }

  function apply() {
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach(el => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      el.setAttribute('placeholder', t(el.dataset.i18nPlaceholder));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach(el => {
      el.setAttribute('aria-label', t(el.dataset.i18nAria));
    });
  }

  function set(next) {
    if (next !== 'hi' && next !== 'en') return;
    lang = next;
    try { localStorage.setItem(KEY, lang); } catch (e) { /* storage blocked */ }
    apply();
    listeners.forEach(fn => { try { fn(lang); } catch (e) { console.error(e); } });
  }

  window.janavaniI18n = {
    STRINGS,
    get: () => lang,
    set,
    toggle: () => set(lang === 'hi' ? 'en' : 'hi'),
    speechLang: () => (lang === 'hi' ? 'hi-IN' : 'en-IN'),
    t,
    apply,
    onChange: fn => listeners.push(fn)
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', apply);
  } else {
    apply();
  }
})();
