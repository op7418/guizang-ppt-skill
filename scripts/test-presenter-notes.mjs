// Run with node --test scripts/test-presenter-notes.mjs. No browser or disk writes required.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

for(const file of ['template.html','template-swiss.html']){
  test(file+' — portable presenter notes', async()=>{
    const source=readFileSync(new URL('../assets/'+file,import.meta.url),'utf8');
    const marker=/<script type="application\/json" id="ppt-portable-notes">(.*?)<\/script>/;
    const runtime=source.slice(source.indexOf('  const noteFile='),source.indexOf('  function frameUrl'));
    const data=new Map([['second','existing draft']]);
    const localStorage={getItem:key=>data.get(key)??null,setItem:(key,text)=>data.set(key,text)};
    let disk=source;
    const handle={
      name:'index.html',requestPermission:async()=>'granted',
      getFile:async()=>({name:handle.name,text:async()=>disk}),
      createWritable:async()=>({write:async text=>{disk=text;},close:async()=>{},abort:async()=>{}})
    };
    const editor={addEventListener(type,fn){this[type]=fn;}};
    const button={},status={style:{}};
    const ids=['first','second'];
    const block={textContent:source.match(marker)[1],nextElementSibling:{textContent:source.match(/const SPEAKER_NOTES = [\s\S]*?window\.__SPEAKER_NOTES__ = SPEAKER_NOTES;/)[0]}};
    const elements={'ppt-note-editor':editor,'ppt-connect-file':button,'ppt-saved':status,'ppt-portable-notes':block};
    const env={
      document:{getElementById:id=>elements[id],addEventListener(){}},
      window:{addEventListener(){},showOpenFilePicker:async()=>[handle]},location:{protocol:'file:',pathname:'/index.html'},
      localStorage,setTimeout,clearTimeout,
      total:ids.length,slideId:i=>ids[i],noteAt:()=>({}),generatedNote:()=>'default',noteStorageKey:id=>id
    };
    const adapter=runInNewContext(runtime+'\nnoteFile',env);
    adapter.mount();
    const edit=(id,text)=>{env.renderedNoteId=id;editor.value=text;editor.input();};
    const text='</script>\n中文';
    edit('first',text);
    assert.equal(data.get('first'),text);
    assert.equal(disk,source);
    await button.onclick();
    const notes=()=>JSON.parse(disk.match(marker)[1]).notes;
    assert.deepEqual(notes(),{first:text,second:'existing draft'});
    assert.equal(disk.replace(marker,''),source.replace(marker,''));
    edit('first','');
    edit('second','changed');
    await adapter.flush();
    assert.deepEqual(notes(),{first:'',second:'changed'});
    disk+='<!-- external edit -->';
    edit('second','local only');
    await adapter.flush();
    assert.equal(notes().second,'changed');
    assert.equal(data.get('second'),'local only');
    assert.equal(button.textContent,'重新连接');
  });
}
