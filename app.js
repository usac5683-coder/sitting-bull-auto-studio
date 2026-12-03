const $ = (id) => document.getElementById(id);
function makeScript(topic, format, language, tone) {
  const short = format === "short";
  if (language === "Bangla") {
    return short
      ? `শিরোনাম: ${topic}\n\n[হুক — ০–৩ সেকেন্ড]\nআপনি কি জানেন ${topic} সম্পর্কে এমন একটি বিষয় আছে, যা আপনাকে অবাক করবে?\n\n[মূল কথা — ৩–৪৫ সেকেন্ড]\nআজকের ভিডিওতে আমরা ${topic} নিয়ে সহজভাবে জানব। প্রথমে বিষয়টির পেছনের গল্পটি বুঝে নেওয়া যাক। এরপর সবচেয়ে গুরুত্বপূর্ণ তথ্যটি হলো—এ বিষয়ে নির্ভরযোগ্য তথ্য যাচাই করা জরুরি।\n\n[শেষ — ৪৫–৬০ সেকেন্ড]\nআপনার কী মনে হয়? কমেন্টে জানান, আর এমন ভিডিও পেতে Sitting Bull সাবস্ক্রাইব করুন।`
      : `শিরোনাম: ${topic}\n\n[INTRO]\nআজকের ভিডিওতে স্বাগতম। আজ আমরা ${topic} নিয়ে বিস্তারিত আলোচনা করব।\n\n[SECTION 1 — পরিচিতি]\nপ্রথমে বিষয়টির প্রেক্ষাপট ও মূল ধারণা বুঝে নেওয়া যাক।\n\n[SECTION 2 — মূল আলোচনা]\n${topic} সম্পর্কে কয়েকটি গুরুত্বপূর্ণ দিক আছে। প্রতিটি তথ্য প্রকাশের আগে নির্ভরযোগ্য উৎস দিয়ে যাচাই করুন এবং প্রয়োজন হলে স্ক্রিনে উৎস দেখান।\n\n[SECTION 3 — কেন গুরুত্বপূর্ণ]\nএই বিষয়টি আমাদের কী শেখায়, সেটি ভেবে দেখা দরকার।\n\n[OUTRO]\nভিডিওটি ভালো লাগলে লাইক দিন, মতামত কমেন্ট করুন এবং Sitting Bull সাবস্ক্রাইব করুন।`;
  }
  return short
    ? `TITLE: ${topic}\n\n[HOOK — 0–3 sec]\nWhat if I told you there is something surprising about ${topic}?\n\n[MAIN — 3–45 sec]\nHere is what you need to know. Start with the key background, then reveal the most interesting verified detail about ${topic}. Keep each sentence short and pair it with a clear visual.\n\n[PAYOFF — 45–55 sec]\nThat is the detail most people miss.\n\n[CTA — 55–60 sec]\nWhat do you think? Comment below and subscribe to Sitting Bull for more.`
    : `TITLE: ${topic}\n\n[INTRO — 0:00–0:30]\nWelcome to Sitting Bull. Today, we are exploring ${topic}. By the end, you will understand the key story and why it matters.\n\n[CHAPTER 1 — BACKGROUND]\nSet the scene. Explain the essential context in simple language. Introduce the people, place, or idea involved.\n\n[CHAPTER 2 — THE MAIN STORY]\nWalk through the most important points about ${topic}. Use specific facts, dates, and examples only after checking reliable sources.\n\n[CHAPTER 3 — WHY IT MATTERS]\nExplain what viewers should take away and what is still uncertain or debated.\n\n[OUTRO]\nIf you enjoyed this video, like it, share your thoughts in the comments, and subscribe to Sitting Bull for more.`;
}
function slug(s){return s.trim().replace(/[<>]/g,"").slice(0,90)}
$("generate").addEventListener("click",()=>{
  const topic=slug($("topic").value);
  if(!topic){$("notice").textContent="Please enter a video topic first."; $("topic").focus(); return;}
  const format=$("kind").value, language=$("language").value, tone=$("tone").value;
  $("script").value=makeScript(topic,format,language,tone);
  $("title").value=(format==="short"?"You Won't Believe This: ":"The Story Behind ")+topic;
  $("description").value=`Explore ${topic} with Sitting Bull.\n\nThis video is for educational and entertainment purposes. Please check the sources mentioned in the video for further reading.\n\nSubscribe to Sitting Bull for more videos.`;
  $("tags").value=`Sitting Bull, ${topic}, facts, history, education, interesting`;
  $("meta").textContent=`${format==="short"?"Short video":"Long video"} · ${language} · ${tone}`;
  $("empty").hidden=true; $("result").hidden=false;
  $("notice").textContent="Draft created. Review and fact-check everything before recording or publishing.";
  $("outputPanel").scrollIntoView({behavior:"smooth",block:"start"});
});
$("copy").addEventListener("click",async()=>{try{await navigator.clipboard.writeText($("script").value);$("copy").textContent="Copied!";}catch(e){$("copy").textContent="Select and copy manually";}});
$("download").addEventListener("click",()=>{
  const content=`${$("title").value}\n\n${$("script").value}\n\nDESCRIPTION\n${$("description").value}\n\nTAGS\n${$("tags").value}`;
  const blob=new Blob([content],{type:"text/plain;charset=utf-8"});const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download="sitting-bull-video-draft.txt";a.click();URL.revokeObjectURL(url);
});
