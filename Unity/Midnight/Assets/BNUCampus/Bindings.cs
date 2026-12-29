using System.Collections.Generic;
using UnityEngine;

namespace Bnu
{
    // The default key identifies an action. Only the local input layer knows the player's keys.
    static class Bindings
    {
        public static readonly KeyCode[] Actions = {
            KeyCode.W,KeyCode.S,KeyCode.A,KeyCode.D,KeyCode.LeftShift,KeyCode.Space,
            KeyCode.E,KeyCode.F,KeyCode.V,KeyCode.Mouse0,KeyCode.Mouse1,KeyCode.R,
            KeyCode.Alpha1,KeyCode.Alpha2,KeyCode.Alpha3,KeyCode.Alpha4,KeyCode.J,KeyCode.Tab,KeyCode.M,KeyCode.C
        };
        public static readonly string[] Names = {
            "前进","后退","向左","向右","冲刺","跳跃","交互 / 自学","骑车","喝咖啡",
            "攻击","瞄准 / 投书","换弹 / 换书","粉笔","签字笔","课本","小怪","技能轮盘","课表","地图","下蹲"
        };
        const string Pref="midnight.keys.1.";
        static readonly Dictionary<KeyCode,KeyCode> keys=new Dictionary<KeyCode,KeyCode>();
        public static readonly List<KeyCode> Allowed=new List<KeyCode>{
            KeyCode.Space,KeyCode.Tab,KeyCode.LeftShift,KeyCode.RightShift,KeyCode.LeftControl,KeyCode.RightControl,
            KeyCode.UpArrow,KeyCode.DownArrow,KeyCode.LeftArrow,KeyCode.RightArrow,
            KeyCode.Mouse0,KeyCode.Mouse1,KeyCode.Mouse2,KeyCode.Mouse3,KeyCode.Mouse4,
            KeyCode.Comma,KeyCode.Period,KeyCode.Slash,KeyCode.Semicolon,KeyCode.Quote,
            KeyCode.LeftBracket,KeyCode.RightBracket,KeyCode.Backslash,KeyCode.BackQuote
        };
        static Bindings(){
            for(int i=0;i<26;i++)Allowed.Add(KeyCode.A+i);
            for(int i=0;i<10;i++)Allowed.Add(KeyCode.Alpha0+i);
        }
        public static void Load(){
            keys.Clear();
            bool legacy=!PlayerPrefs.HasKey(Pref+KeyCode.V);
            foreach(var action in Actions){
                if(legacy&&action==KeyCode.C)continue;
                var previous=legacy&&action==KeyCode.V?KeyCode.C:action;
                var k=(KeyCode)PlayerPrefs.GetInt(Pref+previous,(int)previous);
                if(!Allowed.Contains(k)||keys.ContainsValue(k)){Defaults();return;}
                keys[action]=k;
            }
            if(legacy){
                // Preserve custom coffee keys and any reassigned C or V.
                if(keys[KeyCode.V]==KeyCode.C&&!keys.ContainsValue(KeyCode.V))keys[KeyCode.V]=KeyCode.V;
                keys[KeyCode.C]=!keys.ContainsValue(KeyCode.C)?KeyCode.C:
                    !keys.ContainsValue(KeyCode.V)?KeyCode.V:Allowed.Find(k=>!keys.ContainsValue(k));
            }
        }
        public static void Defaults(){foreach(var a in Actions)keys[a]=a;}
        public static void Save(){
            foreach(var a in Actions)PlayerPrefs.SetInt(Pref+a,(int)keys[a]);
            PlayerPrefs.Save();
        }
        public static KeyCode Get(KeyCode action)=>keys.TryGetValue(action,out var k)?k:action;
        public static bool Held(KeyCode action)=>Input.GetKey(Get(action));
        public static bool Down(KeyCode action)=>Input.GetKeyDown(Get(action));
        public static int Axis(KeyCode positive,KeyCode negative)=>(Held(positive)?1:0)-(Held(negative)?1:0);
        public static int Owner(KeyCode key)=>System.Array.FindIndex(Actions,a=>Get(a)==key);
        public static void Assign(int index,KeyCode next){
            var action=Actions[index];
            int other=Owner(next);
            if(other>=0)keys[Actions[other]]=Get(action);
            keys[action]=next;
            Save();
        }
        public static string Name(KeyCode action)=>Display(Get(action));
        public static string Display(KeyCode key){
            switch(key){
                case KeyCode.Mouse0:return "左键";
                case KeyCode.Mouse1:return "右键";
                case KeyCode.Mouse2:return "中键";
                case KeyCode.Mouse3:return "鼠标 4";
                case KeyCode.Mouse4:return "鼠标 5";
                case KeyCode.LeftShift:return "Shift";
                case KeyCode.RightShift:return "R Shift";
                case KeyCode.LeftControl:return "Ctrl";
                case KeyCode.RightControl:return "R Ctrl";
                case KeyCode.Comma:return ",";
                case KeyCode.Period:return ".";
                case KeyCode.Slash:return "/";
                case KeyCode.Semicolon:return ";";
                case KeyCode.Quote:return "'";
                case KeyCode.LeftBracket:return "[";
                case KeyCode.RightBracket:return "]";
                case KeyCode.Backslash:return "\\";
                case KeyCode.BackQuote:return "`";
            }
            return key.ToString().Replace("Alpha","").Replace("Arrow","");
        }
    }

    public sealed partial class CampusGame
    {
        int listening=-1,conflict=-1;
        KeyCode candidate;
        bool settings;
        static string Key(KeyCode action)=>Bindings.Name(action);
        void CancelEdit(){listening=conflict=-1;}
        void ReadBinding(){
            if(Input.GetKeyDown(KeyCode.Escape)){CancelEdit();return;}
            if(conflict>=0){
                if(Input.GetKeyDown(KeyCode.Return)){Bindings.Assign(listening,candidate);CancelEdit();}
                return;
            }
            foreach(var k in Bindings.Allowed){
                if(!Input.GetKeyDown(k))continue;
                candidate=k;
                conflict=Bindings.Owner(k);
                if(conflict==listening)CancelEdit();
                else if(conflict<0){Bindings.Assign(listening,k);CancelEdit();}
                return;
            }
        }
        void DrawControls(float y){
            float x=width/2-460;
            Box(0,0,width,Screen.height*width/Screen.width,Veil);
            Label(x,y+52,390,"按键设置",34,White);
            if(listening>=0){
                Label(x,y+220,920,Bindings.Names[listening],28,White,true);
                if(conflict>=0){
                    Label(x,y+283,920,Bindings.Display(candidate)+"  已用于  "+Bindings.Names[conflict],19,White,true);
                    if(Tap(x+250,y+364,200,46,"交换按键",Highlight,White)){Bindings.Assign(listening,candidate);CancelEdit();}
                    if(Tap(x+470,y+364,200,46,"取消",InkSoft,White))CancelEdit();
                }else Label(x,y+290,920,"按下新键或鼠标键     Esc 取消",18,White,true);
                return;
            }
            if(Tap(x+794,y+53,126,40,"Esc   返回",Highlight,White)){
                if(menu)OpenMenuPage(0);else settings=false;
            }
            for(int i=0;i<Bindings.Actions.Length;i++){
                float left=x+318*(i/7),top=y+144+54*(i%7);
                Label(left,top+6,150,Bindings.Names[i],16,White);
                if(Tap(left+158,top,124,40,Key(Bindings.Actions[i]),Highlight,White))listening=i;
                Box(left,top+46,282,1,BorderCol);
            }
            Label(x,y+550,240,"鼠标灵敏度     "+mouseSens.ToString("0.00"),16,White);
            mouseSens=GUI.HorizontalSlider(new Rect(x+240,y+555,360,20),mouseSens,.35f,2.4f);
            if(Tap(x+712,y+541,208,44,"恢复默认按键",Highlight,White)){
                Bindings.Defaults();Bindings.Save();
            }
            Label(x,y+616,700,"点击按键修改    /    自动保存",14,Fog);
        }
    }
}
