// Paired synthetic captures. Labels never enter the provider request.
const deliveries = [
  ['Ahmed','printer quotes','flyer','menu'], ['Alia','event photos','stage','crowd'],
  ['Rayyan','floor plans','office','lobby'], ['Imran','tickets','bus','train'],
  ['Hiba','logos','dark','light'], ['Rehan','invoices','April','May'],
  ['Zoya','venue rates','weekday','weekend'], ['Umair','receipts','fuel','parking'],
  ['Qasim','recordings','lecture','workshop'], ['Mariam','mockups','desktop','mobile'],
  ['Haroon','menus','lunch','dinner'], ['Taha','brochures','English','Urdu'],
  ['Rida','reports','sales','inventory'], ['Yusuf','passes','guest','staff'],
  ['Faiza','samples','red','blue'], ['Zain','contracts','rental','service'],
  ['Farah','certificates','training','safety'], ['Hamid','maps','north','south'],
  ['Noor','budgets','travel','food'], ['Daniyal','estimates','repair','replacement'],
]
const tasks = [
  ['print the boarding pass','boarding pass print karna','a refund','refund','train','bus','dentist'],
  ['clean the camera lens','camera lens saaf karna','the venue address','venue ka address','indoor','outdoor','team sync'],
  ['fix the broken link','broken link theek karna','the WiFi password','WiFi ka password','annual','monthly','client demo'],
  ['pack my shoes','shoes pack karna','a ride','lift','Lahore','Karachi','football practice'],
  ['edit the reel','reel edit karni','the raw clips','raw clips','short','long','design review'],
  ['submit my timesheet','timesheet submit karni','a deadline extension','extension','cash','card','budget review'],
  ['buy envelopes','envelopes khareedne','the guest list','guest list','buffet','set menu','wedding rehearsal'],
  ['wash the car','gaari dhoni','the spare key','extra chaabi','lease','purchase','driving lesson'],
  ['back up the laptop','laptop ka backup lena','the slides','slides','Zoom','Meet','standup'],
  ['water my plants','paudon ko paani dena','a ladder','seedhi','roses','lilies','gardening class'],
  ['order groceries','grocery order karni','the recipe','recipe','pizza','biryani','lunch with family'],
  ['renew my membership','membership renew karni','a discount','discount','basic','premium','yoga class'],
  ['finish the spreadsheet','spreadsheet poori karni','the totals','totals','Excel','Sheets','planning meeting'],
  ['charge the phone','phone charge karna','a charger','charger','iPhone','Pixel','interview'],
  ['paint the kitchen','kitchen paint karna','the colour chart','colour chart','green','yellow','site visit'],
  ['scan the lease','lease scan karni','a deposit receipt','deposit ki receipt','flat','house','property viewing'],
  ['post the parcel','parcel bhejna','tracking details','tracking details','express','standard','courier pickup'],
  ['replace the battery','battery badalni','a warranty card','warranty card','new','used','bike service'],
]

export function cases() {
  const rows = []
  function pair(label, en, ur, candidates=[], match=null) {
    for (const [language,text] of [['en',en],['ur-Latn',ur]]) {
      rows.push({ language, label, match, input:{text,candidates} })
    }
  }
  deliveries.forEach(([name,item,a,b],i)=>{
    const goal = {title:'Get both '+item,kind:'ask',note:name,sent:'Please send both '+item+' ('+a+' and '+b+').'}
    const other = {title:'Arrange pickup',kind:'ask',note:name,sent:'Can you confirm a pickup time?'}
    const same = {...goal,note:deliveries[(i+1)%deliveries.length][0]}
    const list = [[goal],[other,goal],[goal,same],[same,goal,other]][i%4]
    const update = (label,en,ur)=>pair(label,en,ur,list,list.indexOf(goal))
    update('waiting',name+' promised to send the '+item+' tomorrow.', name+' ne kaha '+item+' kal bhej dein ge')
    update('waiting','Still no '+item+' from '+name+'.',name+' se '+item+' abhi tak nahi mile')
    update('fulfilled','I got both '+item+' from '+name+'.',name+' se dono '+item+' mil gaye')
    update('partial',name+' sent only the '+a+' one of the two '+item+'. Still waiting on '+b+'.',name+' ke '+item+' mein sirf '+a+' wala mila, '+b+' baqi hai')
    update('declined',name+' says they cannot provide the '+item+' at all.',name+' ne '+item+' bhejne se mana kar diya')
    update('waiting',name+' is working on the '+item+', nothing delivered yet.',item+' pe '+name+' ka kaam jaari hai, abhi kuch nahi mila')
    pair('ambiguous',name+' replied.',name+' ka jawab aa gaya',[goal,other])
    pair('unrelated',name+' sent me the cricket score.',name+' ne cricket ka score bheja',[other,goal])
  })
  tasks.forEach(([en,ur,ask,maango,a,b,event],i)=>{
    const who=deliveries[i][0], hour=(i%11)+1
    pair('do', i%2 ? en+' by Friday' : 'I need to '+en, ur+(i%2?' hai Friday tak':' hai'))
    pair('ask','Ask '+who+' for '+ask,who+' se '+maango+' maangna hai')
    pair('decide',i%2?'Choose between '+a+' and '+b:'Should I go with '+a+' or '+b+'?',a+' ya '+b+'? faisla karna hai')
    pair('schedule',event+' tomorrow at '+hour+' pm','kal '+hour+' baje '+event+' hai')
    pair('let_go','I have decided to drop my plan to '+en+'.',ur+' tha lekin ab ye plan chhor diya hai')
  })
  return rows
}
