// Explicit test fixtures, excluded from deployed output.
function currentSankeyFixture(count){return Array.from({length:count},(_,i)=>({
 id:'private-id-'+i,title:i===0?'A very long programme name for postgraduate research <img src=x>':'Programme '+(i+1),org:'Private organisation',notes:'Private note',url:'https://private.example',linkedId:[1,2].includes(i%5)?'private-id-0':null,email:'private@example.test',documents:['private-document'],
 category:['admission','scholarship','grant','job','general'][i%5],status:['preparing','submitted','interview','offer','waitlisted','rejected','withdrawn'][i%7],cycleYear:i%2?2025:2026,attempt:i%3+1,
 deadline:Date.UTC(2027,0,count-i),createdAt:1,updatedAt:2,priority:2,pipeline:[],statusHistory:[{status:'offer',at:1,inferred:true},{status:'interview',at:2}]
}));}
module.exports={currentSankeyFixture};
