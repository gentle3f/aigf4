/** Illustrative payloads adapted from the R5 research library. A seed is
 * not a fact or a mandate to insert a named object. Required tags describe
 * explicitly allowed world affordances, not guessed genre conventions. */
type Seed={card:string;requires:readonly string[];example:string;source:string};
export const NARRATIVE_SEEDS:readonly Seed[]=[
 {card:'N01',requires:['magic'],example:'不起眼的容器內保留一小片異常生態；也可是一件純粹稀有、漂亮而有收藏價值的法器。',source:'R5:T01,T05'},
 {card:'N01',requires:['advanced-tech'],example:'舊設備內有罕見工藝模組，或者一件失傳設計的原型；收藏與實際使用價值可以不同。',source:'R5:T02,T10'},
 {card:'N01',requires:[],example:'市場上一件舊錶、舊畫或工藝品有可辨認的罕見版本；也可遇到真實的優惠或單純合眼緣的收藏品。',source:'R5:L01,L08'},
 {card:'N02',requires:['magic'],example:'幾件不同年代的器物共享工匠特徵，可能各有用途，並非必須集齊才能發揮力量。',source:'R5A1'},
 {card:'N02',requires:[],example:'舊商標、製作記號和地方檔案共同指向早已結業的工坊，提供可查證的來歷。',source:'R4A03'},
 {card:'N03',requires:[],example:'公開活動抽出一個貴賓名額；有趣的客人遞來一張自願參加的請柬；商家正好拿出一件玩家喜歡的新品。',source:'R5:E01,T18'},
 {card:'N04',requires:[],example:'有潛力的新秀、未成名匠人或轉行者正在尋找自己的機會；他的強項透過具體表現顯現。',source:'R3C001'},
 {card:'N05',requires:[],example:'對手誤以為角色仍只是當年的普通參與者，在公開場合提出挑戰；實力差距可令結果乾脆而爽快。',source:'R5:V01,V03'},
 {card:'N06',requires:['magic'],example:'有特殊獎品、公開名次及師門名聲的宗門大比，各方天才有獨立備戰路線。',source:'R5A2'},
 {card:'N06',requires:[],example:'已有章程的資格賽、選拔、同業大賽或公開展示，讓角色可以期待一個明確日期和實際回報。',source:'R5A2'},
 {card:'N07',requires:[],example:'曾真正教導角色的前輩有一個尚未完成的私人計劃；過往話語與現有記錄不一致，可由證據逐步揭露。',source:'R5A5'},
 {card:'N08',requires:[],example:'地方代表爭論通行權、資源渠道或制度變革，已知決策將改變居民與勢力的實際生活。',source:'R5A3'},
 {card:'N09',requires:[],example:'真正資助過組織的副手要求改組；不同成員有各自理由支持或反對，而非全員突然變心。',source:'R5:V07'},
 {card:'N10',requires:['magic'],example:'同一批材料在不同火候或手法下顯出可觀察差異；讓玩家享受工藝細節及掌握感。',source:'R4A01'},
 {card:'N10',requires:[],example:'修正一個細節後，作品、實驗讀數或練習動作出現具體改善；可繼續細磨，不必馬上引入訪客。',source:'R5A4'},
 {card:'N11',requires:[],example:'已驗證的新用途令使用者想借用、購買或共同研究；玩家亦可以保留成果供自己使用。',source:'R5A4'},
 {card:'N12',requires:[],example:'不同版本的帳冊、舊圖或公開記錄可互相查證；日期差異可能有普通解釋，也可能指向已有的秘密。',source:'R4A03'},
 {card:'N13',requires:[],example:'先前一直無法解釋的細節，與現在已取得的證據共同指向同一結果；給足夠篇幅呈現理解轉變及人物反應。',source:'R4C006,R4C007'},
 {card:'N14',requires:['magic'],example:'在已擁有的私人小天地、空中庭院或奇異景觀中，享受真正舒適的住所和珍藏。',source:'R5:T14'},
 {card:'N14',requires:[],example:'精緻餐飲、收藏、新住所、私人工作空間、旅行風景或單純安靜的一天，讓已有成果變成可感生活。',source:'R5A6'},
 {card:'N15',requires:[],example:'熟人分享一件自己近日熱衷的事，或邀請玩家試食、看演出、聊收藏；關係不必立即升級。',source:'R4A06'},
 {card:'N16',requires:[],example:'舊友已發展自己的事業或生活，重逢可帶來共同回憶、互惠或各自近況，而不是必然求助。',source:'R2:A12'},
 {card:'N17',requires:['advanced-tech'],example:'已知可達的航線通往有特殊觀測設施、地貌和文化的地方；旅途本身可以有價值。',source:'R5:L08,L10'},
 {card:'N17',requires:[],example:'新路線有地方特產、景色、住客及不同生活習慣，可在目的地工作、旅行或純遊覽。',source:'R4A07'},
 {card:'N18',requires:[],example:'使用已存在的威脅和具體受影響對象形成高潮；不要另外發明敵人或無根據提高難度。',source:'R5:E13'},
 {card:'N19',requires:[],example:'已知對手的計劃在可見渠道留下實質結果，玩家可以認真應對、利用新局面或保持原有方向。',source:'R5:V05,V07'},
 {card:'N20',requires:[],example:'符合現有財力的稀有收藏、優質住所、旅行服務或高級工藝品，讓玩家有真正好東西可以選擇。',source:'R5:T17,E14'},
 {card:'N21',requires:[],example:'客戶對同一成果提出買斷、持續供應或共同開發等不同條件；只按真實可用資源提供選擇。',source:'R4A02'},
 {card:'N22',requires:['special-biology','magic'],example:'罕見植物或小獸有與環境相關的天賦、外形和習性；可以成為伙伴，亦可以只觀察牠。',source:'R5:T07,T16'},
 {card:'N22',requires:['special-biology'],example:'世界原本容許的特殊生物，具有具體生活需求及可觀察潛能，而不是單純戰鬥數字。',source:'R5:T12,T16'},
 {card:'N23',requires:['magic'],example:'已知入口通往具獨立自然法則的藏城、秘境或舊聚落，兼有景觀、住民、材料和可探索用途。',source:'R5:L03'},
 {card:'N23',requires:['advanced-tech'],example:'舊觀測站或異常地貌保留地方紀錄與設備，可供修復、研究及探索。',source:'R5:L10'},
 {card:'N23',requires:[],example:'已有地點線索指向一個與普通環境不同的地方；以可驗證特徵、居民或歷史增加具體感。',source:'R4A03'},
 {card:'N24',requires:[],example:'嚴肅高手在私人興趣上出乎意料，或兩名專家為一件小事各有習慣；保持個性與能力一致。',source:'R5C006'},
 {card:'N25',requires:[],example:'以見證人親眼看見的作品、成績或專業表現，讓名聲、待遇與機會自然改變。',source:'R3C016'},
 {card:'N26',requires:[],example:'重訪舊地可見新店、公共設施、居民去向或已形成的風俗，而不必全部是對玩家的反應。',source:'R5C015'},
 {card:'N27',requires:[],example:'把當前小事寫得有觸感、有細節、有進展，容許自然結束而不用新的鉤子。',source:'R3C010'},
 {card:'N28',requires:[],example:'重現過去約定所涉及的人、地方和實際累積，令如今的成果與當初的處境形成對照。',source:'R4C001'},
 {card:'N29',requires:[],example:'讓已經發生的失敗留下具體後果，同時保留角色仍擁有的能力、人脈與未來方向。',source:'R5A2'},
 {card:'N30',requires:[],example:'從已有異常現象設計可區分兩個假說的觀察；結論只在證據支持時成立。',source:'R3C015'}
];
export function retrieveExample(card:string,tags:readonly string[]):Seed|undefined{
 return NARRATIVE_SEEDS.filter(s=>s.card===card&&s.requires.every(t=>tags.includes(t))).sort((a,b)=>b.requires.length-a.requires.length)[0];
}
