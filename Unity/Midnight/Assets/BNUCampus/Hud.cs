using UnityEngine;
using static Bnu.Campus;
namespace Bnu
{
    public sealed partial class CampusGame
    {
        Font font;
        GUIStyle text,btnStyle,fieldStyle;
        static readonly Color Veil=new Color(.004f,.009f,.019f,.955f),Highlight=new Color(1,1,1,.064f);
        static Color Letter(Color c)=>new Color(1,1,1,c.a);
        static readonly Color Ink=new Color(.009f,.011f,.014f,.88f),InkDeep=new Color(.006f,.008f,.01f,.89f),
            InkSoft=new Color(.006f,.007f,.01f,.52f),BorderCol=new Color(1,1,1,.18f),
            Fog=new Color(1,1,1,.72f),Mint=new Color(.95f,.67f,.05f),
            PubgTeal=new Color(.29f,.8f,.96f),Gold=new Color(1f,.72f,.15f),
            ZoneBlue=new Color(.24f,.64f,.96f),Danger=new Color(1,.28f,.19f),White=Color.white;
        static readonly string[] ShortLabels={"教二","教四","教八","教十","前主楼","东门","图书馆","教三","杏坛","学八","总务","生实"};
        float width;

        void EnsureStyles(){
            if(text==null)text=new GUIStyle(GUI.skin.label){font=font,clipping=TextClipping.Clip,padding=new RectOffset()};
            if(btnStyle==null)btnStyle=new GUIStyle(GUI.skin.button){font=font,fontSize=15};
            if(fieldStyle==null)fieldStyle=new GUIStyle(GUI.skin.textField){font=font,fontSize=17,alignment=TextAnchor.MiddleLeft};
        }
        void Box(float x,float y,float w,float h,Color c){
            GUI.color=c;GUI.DrawTexture(new Rect(x,y,w,h),Texture2D.whiteTexture);GUI.color=Color.white;
        }
        void Frame(float x,float y,float w,float h,Color c){
            Box(x,y,w,1,c);Box(x,y+h-1,w,1,c);Box(x,y,1,h,c);Box(x+w-1,y,1,h,c);
        }
        void Card(float x,float y,float w,float h,Color accent){
            Box(x,y,w,h,Ink);
            Frame(x,y,w,h,BorderCol);
            Box(x,y,w,3,accent);
        }
        void SideCard(float x,float y,float w,float h,Color accent){
            Box(x,y,w,h,InkSoft);
            Frame(x,y,w,h,BorderCol);
            Box(x,y,3,h,accent);
        }
        void Label(float x,float y,float w,string s,int size,Color c,bool center=false){
            text.normal.textColor=Letter(c);text.wordWrap=false;text.fontSize=size;
            text.alignment=center?TextAnchor.MiddleCenter:TextAnchor.MiddleLeft;
            GUI.Label(new Rect(x,y,w,size+10),s,text);
        }
        void ShadowLabel(float x,float y,float w,string s,int size,Color c,bool center=false){
            text.wordWrap=false;text.fontSize=size;
            text.alignment=center?TextAnchor.MiddleCenter:TextAnchor.MiddleLeft;
            text.normal.textColor=new Color(0,0,0,.78f);
            GUI.Label(new Rect(x+1,y+1,w,size+10),s,text);
            text.normal.textColor=Letter(c);
            GUI.Label(new Rect(x,y,w,size+10),s,text);
        }
        void RightLabel(float x,float y,float w,string s,int size,Color c){
            text.wordWrap=false;text.fontSize=size;text.alignment=TextAnchor.MiddleRight;
            text.normal.textColor=new Color(0,0,0,.75f);
            GUI.Label(new Rect(x+1,y+1,w,size+10),s,text);
            text.normal.textColor=Letter(c);
            GUI.Label(new Rect(x,y,w,size+10),s,text);
        }
        void Center(float y,string s,int size,Color c)=>ShadowLabel(0,y,width,s,size,c,true);
        void Pin(Vector3 p,string desc,Color tint,float w=128){
            var v=Map.View.WorldToViewportPoint(p);
            if(v.z<=0 || v.x<.03f||v.x>.97f||v.y<.08f||v.y>.90f)return;
            float x=width*v.x,y=(1-v.y)*720;
            if(y<75||y>592||(x+w/2>width-220&&y>440)||(Connected&&x-w/2<218&&y>441))return;
            ShadowLabel(x-w/2,y,w,desc,12,tint,true);
            for(int i=0;i<4;i++) Box(x-4+i,y+23+i,8-i*2,1,tint);
        }
        void DrawLoadingScreen(){
            if(webPoster)return;
            float h=Screen.height*width/Screen.width;
            Evening(h);
            Box(0,0,width,h,new Color(0,0,0,.22f));
            TitleBlock(width*.75f-174,h*.33f-65);
            float x=width*.078f,y=h*.86f,w=width-2*x;
            Box(x,y,w,2,BorderCol);
            Box(x,y,w*Mathf.Clamp01(loadProgress),2,White);
            ShadowLabel(x,y+10,w-140,loadStatus,15,White);
            if(string.IsNullOrEmpty(campusError)){
                RightLabel(x+w-96,y+10,96,Mathf.FloorToInt(loadProgress*100)+"%",15,White);
            }else if(Tap(x+w-120,y+8,120,36,"重试加载",Highlight,White))RetryLoadCampus();
        }
        static readonly string[] headings={"N","NE","E","SE","S","SW","W","NW"};
        void DrawCompass(){
            float cx=width*.5f;
            for(int i=-16;i<=16;i++){
                int bearing=(Mathf.FloorToInt(me.yaw/5)+i+360)*5%360;
                float delta=Mathf.DeltaAngle(me.yaw,bearing),x=cx+delta*3.15f;
                float fade=Mathf.Clamp01((82-Mathf.Abs(delta))*.06f);
                bool major=bearing%15==0,cardinal=bearing%45==0;
                Color tint=White;tint.a=fade;
                if(major)ShadowLabel(x-19,cardinal?9:12,38,cardinal?headings[bearing/45]:bearing.ToString(),cardinal?15:11,tint,true);
                Box(x,35,1,major?8:4,new Color(1,1,1,fade*(major?.85f:.51f)));
            }
            for(int i=0;i<6;i++)Box(cx-6+i,6+i,12-2*i,1,White);
            Box(cx-1,34,2,13,White);
            if(Match.IsNight){
                Vector3 to=Doors[5]-Position;
                float d=Mathf.DeltaAngle(me.yaw,Mathf.Atan2(to.x,to.z)*Mathf.Rad2Deg);
                ShadowLabel(cx+Mathf.Clamp(d,-75,75)*3.15f-48,46,96,"东门 "+(int)to.magnitude+"m",12,Gold,true);
            }
        }
        void DrawTopRightBadges(){
            float r=width-25;
            string phase=Match.IsNight?("第 "+Wave+" 波"):Match.Slot<0?"课间":"第 "+(Match.Slot+1)+" 节课";
            if(Connected){
                RightLabel(r-215,12,83,players.Count.ToString(),24,White);
                RightLabel(r-132,19,32,"在线",12,Fog);
                Box(r-88,21,1,21,BorderCol);
            }
            RightLabel(r-86,12,86,Round.Clock(Match.Minute),24,White);
            RightLabel(r-210,45,210,phase,13,Match.IsNight?Gold:White);
            ShadowLabel(24,18,250,Key(KeyCode.Tab)+(Match.Admin?"   全校课表":"   课表"),14,White);
        }
        void DrawBottomVitals(float hp,float stamina){
            float cx=width*.5f,x=cx-148;
            Box(x-1,662,298,15,InkSoft);
            Box(x,663,296*Mathf.Clamp01(hp*.01f),13,hp<35?Danger:White);
            for(int i=1;i<=3;i++)Box(x+i*74,663,1,13,new Color(0,0,0,.25f));
            if(stamina<99.9f||me.coffee>0){
                Box(x,656,296,4,InkSoft);
                Box(x,656,296*stamina*.01f,4,me.exhausted?Danger:Gold);
            }
            if(hp<99.9f)RightLabel(x-55,653,48,Mathf.CeilToInt(hp).ToString(),17,White);
            string sub=me.stained?"去教三楼":me.cup?Key(KeyCode.V)+"  喝咖啡":me.crouching?"蹲行":me.exhausted?"体力耗尽":me.coffee>0?"咖啡   "+Mathf.CeilToInt(me.coffee)+" s":"";
            if(sub!="")Center(681,sub,13,Gold);
        }
        Camera miniCam;
        RenderTexture miniTex,bigMapTex;
        Vector3 lastMiniPos;
        float nextMiniRender,nextBigRender;
        int lastMiniChunks=-1,lastBigChunks=-1;
        Vector2 bigMapCenter;
        float bigMapOrtho=240f;
        bool bigMapDirty=true,bigMapDragging;
        Vector2 bigMapLastMouse;
        const float MiniOrtho=115f;
        static readonly (float x,float z,string name,bool major)[] CampusLandmarks={
            (-9,25,"京师广场",true),(-44,12,"木铎",false),
            (-115,-8,"英东楼",false),(104,-2,"京师大厦",false),
            (-150,128,"教九楼",false),(-108,253,"教七楼",false),(-124,329,"电子楼",false),
            (-278,135,"四合院",true),(-240,262,"京师学堂",true),(-292,374,"科技楼",true),
            (-416,135,"邱季端体育馆",true),(-428,365,"东田径场",true),(-558,365,"西田径场",true),
            (-416,1,"学9楼",false),(-275,18,"学16楼",false),(-550,138,"学6/7/17/18",false),
            (-660,138,"学5楼",false),(-674,22,"兰蕙公寓·餐厅",false),(-674,66,"天猫校园",false),
            (-620,6,"新乐群食堂",false),(-549,38,"学五食堂",false),(-549,-4,"民族餐厅(学八)",false),
            (-503,48,"物美学子超市",false),(-503,10,"大浴室·美食街",false),(-440,-34,"学10–15楼",false),
            (-662,243,"学4楼",false),(-662,310,"学3楼",false),(-662,376,"学2楼",false),(-662,442,"学1楼",false),
            (-660,483,"田家炳艺术楼",false),(-508,498,"学生活动中心",false),(-391,507,"环科楼",false),
            (103,215,"新松公寓",false),(114,334,"留学生公寓",false),(112,275,"留学生食堂(学六)",false),
            (-576,584,"化学楼",false),(-396,588,"生地楼",false),(-593,653,"档案馆",false),
            (-566,710,"生物园",true)
        };
        void ToggleBigMap(){
            bigMap=!bigMap;
            bigMapDragging=false;
            if(bigMap){
                showMap=false;
                bigMapCenter=new Vector2(Mathf.Clamp(Position.x,-710f,176f),Mathf.Clamp(Position.z,-55f,748f));
                bigMapOrtho=Mathf.Clamp(bigMapOrtho,70f,460f);
                bigMapDirty=true;
                Release();
            }else{
                Lock();
            }
        }
        void EnsureOverheadCam(){
            if(miniCam)return;
            miniTex=new RenderTexture(256,256,16,RenderTextureFormat.ARGB32);
            miniTex.wrapMode=TextureWrapMode.Clamp;
            miniCam=new GameObject("MinimapCam").AddComponent<Camera>();
            miniCam.targetTexture=miniTex;
            miniCam.orthographic=true;
            miniCam.orthographicSize=MiniOrtho;
            miniCam.aspect=1f;
            miniCam.cullingMask=~(1<<30);
            miniCam.clearFlags=CameraClearFlags.SolidColor;
            miniCam.backgroundColor=new Color(.09f,.11f,.13f,1f);
            miniCam.nearClipPlane=5f;
            miniCam.farClipPlane=260f;
            miniCam.allowMSAA=false;
            miniCam.enabled=false;
            lastMiniPos=new Vector3(99999f,0,99999f);
        }
        void RenderOverhead(RenderTexture rt,float cx,float cz,float ortho){
            miniCam.targetTexture=rt;
            miniCam.orthographicSize=ortho;
            miniCam.transform.SetPositionAndRotation(new Vector3(cx,195f,cz),Quaternion.Euler(90f,0f,0f));
            bool prevFog=RenderSettings.fog;
            var prevShadow=Map.Sun.shadows;
            RenderSettings.fog=false;
            Map.Sun.shadows=LightShadows.None;
            Map.Sun.transform.rotation=Quaternion.Euler(76f,32f,0f);
            Map.Sun.color=new Color(.96f,.97f,1f);
            Map.Sun.intensity=1.25f;
            Map.SetSkyPalette(new Color(.34f,.42f,.56f),new Color(.42f,.48f,.58f),new Color(.24f,.25f,.24f),Vector3.up,Color.white,.25f);
            miniCam.Render();
            RenderSettings.fog=prevFog;
            Map.Sun.shadows=prevShadow;
            Lighting();
        }
        void UpdateMinimapCam(){
            if(menu||paused||!campusReady||Match==null||Match.State!=Mode.Walk)return;
            EnsureOverheadCam();
            if(bigMap){
                if(!bigMapTex){
                    bigMapTex=new RenderTexture(768,768,16,RenderTextureFormat.ARGB32);
                    bigMapTex.wrapMode=TextureWrapMode.Clamp;
                    bigMapDirty=true;
                }
                if(bigMapDirty||Time.unscaledTime>=nextBigRender||Map.LoadedChunks!=lastBigChunks){
                    bigMapDirty=false;
                    nextBigRender=Time.unscaledTime+0.35f;
                    lastBigChunks=Map.LoadedChunks;
                    RenderOverhead(bigMapTex,bigMapCenter.x,bigMapCenter.y,bigMapOrtho);
                }
                return;
            }
            var pos=Position;
            if((pos-lastMiniPos).sqrMagnitude<0.09f&&Time.unscaledTime<nextMiniRender&&Map.LoadedChunks==lastMiniChunks)return;
            lastMiniPos=pos;
            nextMiniRender=Time.unscaledTime+0.20f;
            lastMiniChunks=Map.LoadedChunks;
            RenderOverhead(miniTex,pos.x,pos.z,MiniOrtho);
        }
        void DrawMinimap(){
            const float ms=188f,c=ms*0.5f;
            const float scale=ms/(MiniOrtho*2f);
            float mx=width-ms-22f,my=508f,px=Position.x,pz=Position.z;
            int left=Mathf.Max(0,Mathf.CeilToInt((float)((Match.IsNight?Round.Duration:Round.NightAt)-Match.Seconds)));
            ShadowLabel(mx,my-37,108,Match.IsNight?"东门撤离中":"距东门开放",12,White);
            RightLabel(mx+ms-76,my-43,76,(left/60)+":"+(left%60).ToString("00"),21,Match.IsNight?Gold:White);
            GUI.BeginGroup(new Rect(mx,my,ms,ms));
            if(miniTex){GUI.DrawTexture(new Rect(0,0,ms,ms),miniTex,ScaleMode.StretchToFill,false);Box(0,0,ms,ms,InkSoft);}
            else Box(0,0,ms,ms,InkDeep);
            for(int i=-2;i<=2;i++){
                Box(c+(i*100-px%100)*scale,0,1,ms,new Color(1,1,1,.10f));
                Box(0,c-(i*100-pz%100)*scale,ms,1,new Color(1,1,1,.10f));
            }
            for(int i=0;i<Doors.Length;i++){
                float dx=c+(Doors[i].x-px)*scale,dy=c-(Doors[i].z-pz)*scale;
                if(dx<3||dx>ms-3||dy<3||dy>ms-3){
                    if(i==5&&Match.IsNight){
                        Vector2 dir=new Vector2(dx-c,dy-c).normalized;
                        Box(c+dir.x*84-4,c+dir.y*84-4,8,8,Gold);
                    }
                    continue;
                }
                ShadowLabel(Mathf.Clamp(dx-23,0,ms-46),Mathf.Clamp(dy-24,1,ms-23),46,ShortLabels[i],11,i==5?Gold:White,true);
                Box(dx-2,dy-2,4,4,i==5?Gold:White);
            }
            foreach(var a in crowd){
                float x=c+(a.pos.x-px)*scale,y=c-(a.pos.z-pz)*scale;
                if(x<2||x>ms-2||y<2||y>ms-2)continue;
                Box(x-2,y-2,4,4,a.student?Fog:a.monster?Gold:Danger);
            }
            foreach(var q in players)if(q!=me&&q.Walking&&q.team==me.team){
                float tx=c+(q.pos.x-px)*scale,ty=c-(q.pos.z-pz)*scale;
                if(tx>=3&&tx<=ms-3&&ty>=3&&ty<=ms-3)Box(tx-3,ty-3,6,6,PubgTeal);
            }
            // Player marker locked strictly at center (c, c); only the view cone & pointer rotate by yaw.
            float rad=me.yaw*Mathf.Deg2Rad;
            float fx=Mathf.Sin(rad),fy=-Mathf.Cos(rad);
            float rx=Mathf.Cos(rad),ry=Mathf.Sin(rad);
            for(int d=5;d<=21;d+=2){
                float spread=d*0.46f;
                float alpha=0.24f*(1f-d/25f);
                for(float s=-spread;s<=spread;s+=2.2f)
                    Box(c+fx*d+rx*s-1.1f,c+fy*d+ry*s-1.1f,2.3f,2.3f,new Color(1,1,1,alpha));
            }
            for(int d=4;d<=9;d++){
                float hw=(10-d)*0.42f;
                Box(c+fx*d-hw,c+fy*d-hw,hw*2f+1f,hw*2f+1f,Gold);
            }
            Box(c-4.5f,c-4.5f,9f,9f,InkDeep);
            Box(c-3.5f,c-3.5f,7f,7f,Gold);
            ShadowLabel(ms-24,0,24,"N",13,White,true);
            ShadowLabel(5,ms-21,125,Key(KeyCode.M)+"  地图",11,Gold);
            GUI.EndGroup();
            Frame(mx,my,ms,ms,new Color(1,1,1,.57f));
        }
        void DrawBigMap(){
            float h=Screen.height*width/Screen.width;
            Box(0,0,width,h,Veil);
            float mapSz=580f,pw=mapSz+24f,ph=mapSz+92f;
            float px=width/2-115,py=(720f-ph)*.5f;
            float left=width/2-459;
            Label(left,104,310,"北京师范大学    /    海淀校园",14,Fog);
            Label(left,144,310,"校园地图",36,White);
            Label(left,247,310,"当前时间",16,Fog);
            RightLabel(left,247,256,Round.Clock(Match.Minute),16,White);
            Box(left,287,256,1,BorderCol);
            Label(left,305,310,Match.IsNight?"封校":"东门开放",16,Fog);
            RightLabel(left,305,256,Match.IsNight?"00:00":"21:30",16,White);
            Label(left,610,280,Key(KeyCode.M)+"    返回",16,White);
            Label(px+12,py+12,240,"缩放   "+(240f/bigMapOrtho).ToString("0.0")+"×",14,White);
            if(GUI.Button(new Rect(px+pw-268,py+10,36,28),"-",btnStyle)){bigMapOrtho=Mathf.Clamp(bigMapOrtho*1.28f,70f,460f);bigMapDirty=true;}
            if(GUI.Button(new Rect(px+pw-226,py+10,36,28),"+",btnStyle)){bigMapOrtho=Mathf.Clamp(bigMapOrtho*0.78f,70f,460f);bigMapDirty=true;}
            if(GUI.Button(new Rect(px+pw-184,py+10,54,28),"定位",btnStyle)){bigMapCenter=new Vector2(Mathf.Clamp(Position.x,-710f,176f),Mathf.Clamp(Position.z,-55f,748f));bigMapOrtho=200f;bigMapDirty=true;}
            if(GUI.Button(new Rect(px+pw-124,py+10,54,28),"全校",btnStyle)){bigMapCenter=new Vector2(-268f,346f);bigMapOrtho=445f;bigMapDirty=true;}
            if(GUI.Button(new Rect(px+pw-64,py+10,52,28),"关闭",btnStyle)){ToggleBigMap();return;}

            Rect mapRect=new Rect(px+12f,py+46f,mapSz,mapSz);
            var ev=Event.current;
            if(ev.type==EventType.MouseDown&&ev.button==0&&mapRect.Contains(ev.mousePosition)){
                bigMapDragging=true;bigMapLastMouse=ev.mousePosition;ev.Use();
            }else if(ev.type==EventType.MouseUp&&ev.button==0){
                bigMapDragging=false;
            }else if(bigMapDragging&&ev.type==EventType.MouseDrag){
                Vector2 delta=ev.mousePosition-bigMapLastMouse;
                bigMapLastMouse=ev.mousePosition;
                float worldPerPx=(bigMapOrtho*2f)/mapSz;
                bigMapCenter.x=Mathf.Clamp(bigMapCenter.x-delta.x*worldPerPx,-710f,176f);
                bigMapCenter.y=Mathf.Clamp(bigMapCenter.y+delta.y*worldPerPx,-55f,748f);
                bigMapDirty=true;ev.Use();
            }else if(ev.type==EventType.ScrollWheel&&mapRect.Contains(ev.mousePosition)){
                float factor=ev.delta.y<0f?0.84f:1.19f;
                bigMapOrtho=Mathf.Clamp(bigMapOrtho*factor,70f,460f);
                bigMapDirty=true;ev.Use();
            }

            float c=mapSz*0.5f,scale=mapSz/(bigMapOrtho*2f);
            float cx=bigMapCenter.x,cz=bigMapCenter.y;
            GUI.BeginGroup(mapRect);
            if(bigMapTex){GUI.DrawTexture(new Rect(0,0,mapSz,mapSz),bigMapTex,ScaleMode.StretchToFill,false);Box(0,0,mapSz,mapSz,new Color(.01f,.02f,.03f,.38f));}
            else Box(0,0,mapSz,mapSz,InkDeep);

            // 100m campus coordinate grid
            int gx0=Mathf.FloorToInt((cx-bigMapOrtho)/100f)*100,gx1=Mathf.CeilToInt((cx+bigMapOrtho)/100f)*100;
            for(int gx=gx0;gx<=gx1;gx+=100){
                float sx=c+(gx-cx)*scale;
                if(sx>=0&&sx<=mapSz)Box(sx,0,1,mapSz,new Color(1,1,1,.08f));
            }
            int gz0=Mathf.FloorToInt((cz-bigMapOrtho)/100f)*100,gz1=Mathf.CeilToInt((cz+bigMapOrtho)/100f)*100;
            for(int gz=gz0;gz<=gz1;gz+=100){
                float sy=c-(gz-cz)*scale;
                if(sy>=0&&sy<=mapSz)Box(0,sy,mapSz,1,new Color(1,1,1,.08f));
            }

            // Parked bike racks
            if(bigMapOrtho<=360f){
                for(int i=0;i<Map.bikes.Length;i+=6){
                    var b=Map.bikes[i];
                    float bx=c+(b.pos.x-cx)*scale,by=c-(b.pos.z-cz)*scale;
                    if(bx>=4&&bx<=mapSz-4&&by>=4&&by<=mapSz-4)Box(bx-2.5f,by-2.5f,5f,5f,PubgTeal);
                }
            }

            // Extra BNU campus landmarks so students orient immediately
            foreach(var lm in CampusLandmarks){
                if(!lm.major&&bigMapOrtho>360f)continue;
                float lx=c+(lm.x-cx)*scale,ly=c-(lm.z-cz)*scale;
                if(lx<18||lx>mapSz-18||ly<12||ly>mapSz-12)continue;
                ShadowLabel(lx-44,ly-10,88,lm.name,lm.major?12:11,lm.major?new Color(.96f,.93f,.78f):new Color(.82f,.86f,.92f,.88f),true);
            }

            // Mission doors / buildings
            for(int i=0;i<Doors.Length;i++){
                float dx=c+(Doors[i].x-cx)*scale,dy=c-(Doors[i].z-cz)*scale;
                if(dx<4||dx>mapSz-4||dy<4||dy>mapSz-4)continue;
                Box(dx-3.5f,dy-3.5f,7f,7f,InkDeep);
                Box(dx-2.5f,dy-2.5f,5f,5f,i==5?Gold:White);
                ShadowLabel(Mathf.Clamp(dx-34,0,mapSz-68),Mathf.Clamp(dy-23,2,mapSz-22),68,ShortLabels[i],12,i==5?Gold:White,true);
            }

            // Crowd & teammates
            foreach(var a in crowd){
                float ax=c+(a.pos.x-cx)*scale,ay=c-(a.pos.z-cz)*scale;
                if(ax<2||ax>mapSz-2||ay<2||ay>mapSz-2)continue;
                Box(ax-2f,ay-2f,4f,4f,a.student?Fog:a.monster?Gold:Danger);
            }
            foreach(var q in players)if(q!=me&&q.Walking&&q.team==me.team){
                float tx=c+(q.pos.x-cx)*scale,ty=c-(q.pos.z-cz)*scale;
                if(tx>=3&&tx<=mapSz-3&&ty>=3&&ty<=mapSz-3)Box(tx-3.5f,ty-3.5f,7f,7f,PubgTeal);
            }

            // Player marker + view cone
            float ux=c+(Position.x-cx)*scale,uy=c-(Position.z-cz)*scale;
            if(ux>=-10&&ux<=mapSz+10&&uy>=-10&&uy<=mapSz+10){
                float rad=me.yaw*Mathf.Deg2Rad;
                float fx=Mathf.Sin(rad),fy=-Mathf.Cos(rad);
                float rx=Mathf.Cos(rad),ry=Mathf.Sin(rad);
                for(int d=6;d<=26;d+=2){
                    float spread=d*0.46f;
                    float alpha=0.26f*(1f-d/30f);
                    for(float s=-spread;s<=spread;s+=2.5f)
                        Box(ux+fx*d+rx*s-1.2f,uy+fy*d+ry*s-1.2f,2.5f,2.5f,new Color(1,1,1,alpha));
                }
                Box(ux-5.5f,uy-5.5f,11f,11f,InkDeep);
                Box(ux-4f,uy-4f,8f,8f,Gold);
            }

            // Scale bar & North badge
            float barMeters=bigMapOrtho>320f?200f:bigMapOrtho>140f?100f:50f;
            float barPx=barMeters*scale;
            Box(14,mapSz-22,barPx,3,White);
            Box(14,mapSz-26,2,7,White);
            Box(14+barPx-2,mapSz-26,2,7,White);
            ShadowLabel(14,mapSz-42,100,((int)barMeters)+" m",12,White);
            ShadowLabel(mapSz-30,8,24,"N",16,Gold,true);
            GUI.EndGroup();
            Frame(mapRect.x,mapRect.y,mapRect.width,mapRect.height,new Color(1,1,1,.45f));

            Label(px+16,py+ph-34,pw-32,"滚轮缩放     /     拖动平移     /     青点为停车点",13,Fog,true);
        }
        void DrawSquadStrip(){
            if(!Connected)return;
            float sy=692;
            int idx=0;
            foreach(var q in players){
                if(q.team!=me.team)continue;
                sy-=31;idx++;
                Frame(23,sy+3,18,18,White);
                Label(23,sy+1,18,idx.ToString(),12,InkDeep,true);
                ShadowLabel(48,sy-5,122,"P"+(q.id+1)+(q==me?" (你)":""),13,White);
                Box(48,sy+17,137,5,InkSoft);
                Box(48,sy+17,137*Mathf.Clamp01(q.health*.01f),5,q.health<35?Danger:White);
            }
            ShadowLabel(23,sy-29,243,"第 "+(me.team+1)+" 队",13,White);
        }
        void OnGUI(){
            float k=Mathf.Min(Screen.height/720f,Screen.width/1080f);
            if(k<=0)return;
            width=Screen.width/k;
            GUI.matrix=Matrix4x4.TRS(new Vector3(0,campusReady&&!menu?(Screen.height-720*k)*.5f:0,0),Quaternion.identity,new Vector3(k,k,1));
            EnsureStyles();
            if(!campusReady){DrawLoadingScreen();return;}
            if(Match==null)return;
            float flash=me.flash,hp=me.health,stamina=me.energy,toastTime=me.timeLeft,study=me.study,observe=me.observe,forecast=me.forecast;
            string toast=me.toast,prompt=me.prompt;
            if(menu){Lobby(Screen.height/k);return;}
            if(paused||Match.Finished){
                if(settings&&!Match.Finished){DrawControls(0);return;}
                Box(0,0,width,Screen.height/k,Veil);
                float x=width*.112f;
                Label(x,94,440,"北京师范大学    /    海淀校园",15,Fog);
                string title=!Match.Finished?(Connected?"游戏菜单":"暂停"):Match.State==Mode.Escaped?"成功撤离":Match.State==Mode.LockedOut?"午夜封校":me.rescuable&&Connected?"等待救援":"阵亡";
                Label(x,147,536,title,48,White);
                Label(x,237,536,Round.Clock(Match.Minute)+"     /     "+(Match.IsNight?"第 "+Wave+" 波":"21:30 东门开放"),17,White);
                if(!Match.Finished){
                    if(Tap(x,320,312,48,"继续游戏     Enter",Highlight,White,18)){paused=false;Lock();}
                    if(Tap(x,379,312,48,"按键设置",Highlight,White,18))settings=true;
                }
                if(Connected){
                    if(Shareable&&Tap(x,438,312,48,"复制邀请     F9",Highlight,White))CopyCurrentShareUrl();
                    if(Tap(x,497,312,48,"离开房间     F10",Highlight,White))BackToMenu("已退出联机");
                    Label(x,588,500,Shareable?"房间   "+activeRoomCode:"局域网联机",14,Fog);
                }else if(Match.Finished&&Tap(x,438,312,48,"返回大厅     Enter",Highlight,White)){
                    Restart();menu=true;Release();
                }
                if(toastTime>0 && !menu){Card(width/2-230,16,460,34,Gold);Center(20,toast,14,Gold);}
                if(!Map.AllChunksLoaded) Label(width-260,684,240,$"外围建筑加载中 {Map.LoadedChunks}/{Map.TotalChunks}",12,Fog);
                return;
            }
            if(bigMap&&Match.State==Mode.Walk){DrawBigMap();return;}
            if(Event.current.type!=EventType.Repaint)return;
            if(Match.State!=Mode.Walk){
                Box(0,0,width,74,InkDeep);Box(0,560,width,160,InkDeep);
                Center(18,Match.Reason+"      "+Round.Clock(Match.Minute),20,Gold);
                string s=Match.Room<0?"前主楼  ·  训话":Round.Rooms[Match.Room]+"  /  "+Round.Names[(int)Match.Subject];
                Center(242,s,38,White);
                Center(306,Match.State==Mode.Lesson?"课程结束后习得  "+Round.Skills[(int)Match.Subject]:"本次不授予技能",18,Gold);
                Center(584,"剩余 "+Mathf.CeilToInt(Match.Remaining)+" 秒  ·  结束后自动返回",20,White);
                Box(width/2-230,644,460,6,new Color(1,1,1,.16f));Box(width/2-230,644,460*(1-Match.Remaining/Match.Length),6,Gold);
                return;
            }
            if(showMap){DrawSchedule();return;}

            if(flash>0)Box(0,0,width,720,new Color(.88f,.05f,.05f,flash*.52f));
            for(int i=0;i<Doors.Length;i++){
                float d=Vector3.Distance(Position,Doors[i]);
                if(i==5&&!Match.IsNight&&d>90)continue;
                if(i!=5 && d>64)continue;
                string title=Labels[i];
                if(i<4&&Match.Slot>=0&&d<30)title=Round.Names[(int)Match.Schedule[Match.Slot,i]];
                Pin(Doors[i]+Vector3.up*3.3f,title+" "+Mathf.RoundToInt(d)+"m",i==5?Gold:White);
            }
            foreach(var a in crowd){
                float sq=(a.pos-Position).sqrMagnitude;
                if(!a.monster&&!a.wild&&sq<144&&Map.Clear(a.pos,Position))
                    Pin(a.pos+Vector3.up*2.25f,a.frozenUntil>time?(a.rooted?"定身":"眩晕"):a.Title,a.student?PubgTeal:Danger,72);
            }
            foreach(var g in loot)if(g.kind!=Item.Critter&&Vector3.Distance(Position,g.pos)<14)
                Pin(g.pos+Vector3.up*1.3f,Gear[(int)g.kind],Gold,88);

            // Clean center dot crosshair (replaces 4-arm cross)
            Color dotCol=me.aiming?Gold:new Color(1f,1f,1f,.95f);
            Box(width/2-2.5f,357.5f,5f,5f,new Color(0,0,0,.62f));
            Box(width/2-1.5f,358.5f,3f,3f,dotCol);

            DrawCompass();
            DrawTopRightBadges();
            DrawKit();
            DrawBottomVitals(hp,stamina);
            DrawSquadStrip();
            DrawSkillsDock();
            DrawMinimap();BikeHud();
            if(skillWheelOpen){DrawSkillWheel();return;}

            if(toastTime>0&&!toast.EndsWith("换弹中…"))Center(88,toast,15,White);
            if(prompt!=""){
                string hint=prompt.Replace("[E]",Key(KeyCode.E)+"  ").Replace("[R]",Key(KeyCode.R)+"  ").Replace("长按 E ","长按 "+Key(KeyCode.E)+" ");
                float pw=Mathf.Min(620,40+hint.Length*15f);
                Box((width-pw)*.5f,532,pw,38,Ink);
                Center(538,hint,15,White);
            }
            if(study>0){
                Box(width/2-184,576,368,6,InkDeep);
                Box(width/2-184,576,368*study/StudyDuration,6,Gold);
            }
            if(!Map.AllChunksLoaded) RightLabel(width-224,245,204,$"外围建筑 {Map.LoadedChunks}/{Map.TotalChunks}",11,Fog);

            if(me.selfStun>0f){
                Box(width/2-185,432,370,40,new Color(.26f,.06f,.05f,.88f));
                Frame(width/2-185,432,370,40,Danger);
                Center(440,"眩晕瘫坐中  ·  "+me.selfStun.ToString("0.0")+" s",17,White);
            }
            if((Match.Level[5]>0||forecast>0)&&Match.IsNight){
                string side=WaveFrom(Wave);
                string msg=observe>0?"观测中  "+Mathf.CeilToInt(3-observe)+" s":"露天仰望夜空 3 秒";
                if(forecast>0){
                    bool showEta=Match.Level[5]>=2||(Match.Level[5]==0&&forecast>0);
                    int eta=Round.Start+(int)((nextWave+(Wave%2==0?36:57))*(Round.Close-Round.Start)/Round.Duration);
                    msg=nextWave>=Round.Duration?"已是最后一波":"下一波来自"+side+(showEta?(eta>=1440?"  ·  预计封校后抵达":"  ·  预计 "+Round.Clock(eta)+" 抵达东门"):"");
                }
                Center(488,msg,17,Gold);
            }
        }
        string SkillName(int i)=>i==3?"Claude 优惠":Round.Skills[i];
        string SkillState(int i){
            if(Match.Level[i]==0)return "未习得";
            float cooldown=i==0?me.math:i==1?me.bioCd:i==4?me.aiCd:0;
            if(cooldown>.05f)return Mathf.CeilToInt(cooldown)+" s";
            switch(i){
                case 0:return "就绪";
                case 1:return Match.Level[3]>0?"生地楼":"需英语";
                case 2:return me.copiedSkill>=0?"已复制":"观摩";
                case 3:return "被动";
                case 4:return Match.Boost>=3?"满级":Match.Tokens+" / "+(Match.Level[3]>0?3:5);
                default:return "仰望";
            }
        }
        void DrawSchedule(){
            Box(0,0,width,720,Veil);
            float x=width/2-496,skills=x+483,gear=x+778;
            string phase=Match.IsNight?"夜间":Match.Slot<0?"课间":"第 "+(Match.Slot+1)+" 节课";
            Label(x,65,480,phase+"    "+Round.Clock(Match.Minute),35,White);
            RightLabel(gear,76,214,"松开 "+Key(KeyCode.Tab)+" 返回",15,Fog);
            Label(x,152,440,Match.Admin?"全校课表":"课表",23,White);
            Label(skills,152,266,"课程技能",23,White);
            Label(gear,152,214,"随身装备",23,White);
            Box(x,198,451,1,BorderCol);
            Label(x+9,205,72,"上课",13,Fog);
            for(int i=0;i<4;i++)Label(x+79+i*93,205,93,Round.Rooms[i],13,Fog,true);
            for(int s=0;s<Round.Starts.Length;s++){
                float y=237+s*52;
                if(s==Match.Slot){Box(x,y,451,52,Highlight);Box(x,y,3,52,White);}
                Color tint=Match.Minute>=Round.Starts[s]+Round.ClassMinutes?Fog:White;
                Box(x,y,451,1,BorderCol);
                Label(x+9,y+14,68,Round.Clock(Round.Starts[s]),15,tint);
                for(int i=0;i<4;i++){
                    Course c=Match.Schedule[s,i];
                    bool mine=Match.Identity[s]==i;
                    bool known=Match.Admin||Match.Papers.Contains(i)||mine;
                    string title=known?Round.Names[(int)c]+(mine?" *":""):"—";
                    Label(x+79+i*93,y+14,93,title,14,tint,true);
                }
            }
            Label(x,564,445,"*  我的课程",13,Fog);
            Label(x,607,460,"余额  "+me.cash+"      学生卡  "+(IsRemoteClient?me.cardCount:me.cards.Count)+"      Token  "+Match.Tokens,16,White);
            for(int i=0;i<6;i++){
                float y=198+i*59;
                Color tint=Match.Level[i]>0?White:Fog;
                Box(skills,y,260,1,BorderCol);
                SkillIcon(i,skills+12,y+29,tint);
                Label(skills+38,y+4,145,SkillName(i),16,tint);
                Label(skills+38,y+28,145,Round.Names[i]+(Match.Level[i]==1?"   弱化":""),12,Fog);
                RightLabel(skills+160,y+15,99,SkillState(i),14,tint);
            }
            for(int i=0;i<4;i++){
                Item item=i==3?Item.Critter:(Item)(i+1);
                float y=198+i*59;
                Box(gear,y,214,1,BorderCol);
                ItemIcon(gear+3,y+18,item,Owned(item)?White:Fog);
                Label(gear+42,y+15,116,KitName(item),16,Owned(item)?White:Fog);
                RightLabel(gear+157,y+15,55,Owned(item)?KitCount(item):"—",16,White);
            }
            Box(gear,434,214,1,BorderCol);
            Label(gear,449,200,"咖啡",16,White);
            RightLabel(gear,449,214,me.coffee>0?Mathf.CeilToInt(me.coffee)+" s":me.cup?"可饮用":"—",16,White);
        }
        void DrawSkillsDock(){
            float y=Connected?408:647;
            string math=Match.Level[0]>0?"    眩晕 "+SkillState(0):"";
            ShadowLabel(24,y,324,Key(KeyCode.J)+"    技能轮盘"+math,15,White);
            if(Match.Boost>0)ShadowLabel(24,y-27,294,"AI 强化   Lv."+Match.Boost,14,Fog);
        }

        // Cache the disc and the north-facing sector side by side. Rotation follows the input sectors.
        Texture2D wheelTexture;
        void MakeWheel(){
            const int n=512;
            var pixels=new Color32[n*n*2];
            for(int y=0;y<n;y++)for(int x=0;x<n;x++){
                float dx=x-255.5f,dy=y-255.5f,r=Mathf.Sqrt(dx*dx+dy*dy);
                if(r>250)continue;
                float angle=Mathf.Abs(Mathf.Atan2(dx,dy)*Mathf.Rad2Deg);
                bool edge=r>248||Mathf.Abs(r-110)<1||r>110&&Mathf.Abs(Mathf.Repeat(angle,60)-30)*r<42;
                int index=y*n*2+x;
                pixels[index]=edge?new Color32(255,255,255,125):new Color32(8,16,29,(byte)(r<110?242:218));
                if(r>=110&&angle<30)pixels[index+n]=new Color32(255,255,255,(byte)(r>245||angle>29.5f?255:48));
            }
            wheelTexture=new Texture2D(n*2,n,TextureFormat.RGBA32,false);
            wheelTexture.SetPixels32(pixels);wheelTexture.Apply(false,true);
        }
        void SkillIcon(int i,float x,float y,Color c){
            void Line(float a,float b,float d,float e){
                var before=GUI.matrix;
                GUIUtility.RotateAroundPivot(Mathf.Atan2(e-b,d-a)*Mathf.Rad2Deg,new Vector2(x+a,y+b));
                Box(x+a,y+b-.75f,Mathf.Sqrt((d-a)*(d-a)+(e-b)*(e-b)),1.5f,c);
                GUI.matrix=before;
            }
            switch(i){
                case 0:
                    Line(-10,0,-5,0);Line(-5,0,-2,-9);Line(-2,-9,2,8);Line(2,8,5,0);Line(5,0,10,0);break;
                case 1:
                    Line(-7,-9,7,9);Line(7,-9,-7,9);
                    for(int j=-1;j<=1;j+=2){Box(x-8,y+9*j,16,1,c);Box(x-4,y+5*j,8,1,c);}
                    break;
                case 2:
                    Frame(x-10,y-7,11,15,c);Frame(x,y-7,11,15,c);break;
                case 3:
                    Frame(x-9,y-9,19,16,c);Line(-8,7,-8,11);Line(-8,11,-3,7);
                    Label(x-9,y-12,18,"A",11,c,true);break;
                case 4:
                    Frame(x-7,y-7,15,15,c);Frame(x-3,y-3,7,7,c);
                    for(int j=-4;j<=4;j+=4){Box(x+j,y-10,1,3,c);Box(x+j,y+8,1,3,c);Box(x-10,y+j,3,1,c);Box(x+8,y+j,3,1,c);}
                    break;
                case 5:
                    for(int a=-1;a<=1;a+=2)for(int b=-1;b<=1;b+=2){
                        Line(0,10*b,3*a,3*b);Line(3*a,3*b,10*a,0);
                    }
                    break;
            }
        }
        void DrawSkillWheel(){
            if(!wheelTexture)MakeWheel();
            float cx=width*.5f,cy=350;
            Box(0,0,width,720,new Color(.02f,.04f,.08f,.34f));
            var area=new Rect(cx-250,cy-250,500,500);
            GUI.DrawTextureWithTexCoords(area,wheelTexture,new Rect(0,0,.5f,1));
            int choice=skillWheelIdx;
            if(choice>=0){
                var before=GUI.matrix;
                GUIUtility.RotateAroundPivot(choice*60,new Vector2(cx,cy));
                GUI.DrawTextureWithTexCoords(area,wheelTexture,new Rect(.5f,0,.5f,1));
                GUI.matrix=before;
            }
            for(int i=0;i<6;i++){
                float angle=(i*60-90)*Mathf.Deg2Rad;
                float x=cx+Mathf.Cos(angle)*176-72,y=cy+Mathf.Sin(angle)*176;
                Color tint=Match.Level[i]>0||choice==i?White:new Color(1,1,1,.48f);
                SkillIcon(i,x+72,y-36,tint);
                Label(x,y-23,144,Round.Names[i],13,tint,true);
                Label(x,y-2,144,SkillName(i),18,tint,true);
                Label(x,y+23,144,SkillState(i),13,tint,true);
            }
            if(choice<0){
                Center(cy-29,"技能轮盘",21,White);
                Center(cy+8,"鼠标 / 滚轮选择",14,Fog);
                return;
            }
            Center(cy-45,SkillName(choice),21,White);
            string release="松开 "+Key(KeyCode.J)+" 释放";
            string hint=choice==0?"眩晕附近目标":choice==1?"到生地楼做实验":choice==2?(me.copiedSkill>=0?"复制 "+SkillName(me.copiedSkill):"观摩他人施法"):choice==3?"强化优惠":choice==4?"强化技能":"夜间仰望 3 秒";
            Center(cy-7,hint,14,White);
            bool ready=choice==0?me.math<=.05f:choice==2?me.copiedSkill>=0:choice==4&&Match.Boost<3&&Match.Tokens>=(Match.Level[3]>0?3:5)&&me.aiCd<=.05f;
            Center(cy+24,Match.Level[choice]>0&&ready?release:SkillState(choice),13,Fog);
        }
    }
}
