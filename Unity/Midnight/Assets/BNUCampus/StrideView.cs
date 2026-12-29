using UnityEngine;

namespace Bnu {
 public sealed partial class CampusGame {
    // Visual gait follows travelled distance, never input alone. Ignore teleports and vehicle changes.
    Transform freeLeft,freeRight,propHand;
    GameObject prevHeld;
    Runner strideOwner;
    float phase,walk,run,land,push,slide,lowered;
    bool air;
    Vector3 smoothed,lastStep,replicaVelocity;
    int lastShot;
    float fireAge=10,raiseHand,squeeze,follow,recoil,drawDelay;

    void HideArms(){
        if(freeLeft)freeLeft.gameObject.SetActive(false);
        if(freeRight)freeRight.gameObject.SetActive(false);
    }
    void ResetStride(){
        HideArms();
        strideOwner=null;
        phase=walk=run=land=push=slide=lowered=raiseHand=0;
        smoothed=replicaVelocity=Vector3.zero;
        air=false;
        fireAge=10;
    }
    void StrideFrame(float dt){
        if(!me.Walking||me.ride>=0||menu||Match.Finished){
            ResetStride();
            return;
        }
        dt=Mathf.Max(.0001f,dt);
        if(strideOwner!=me||(Position-lastStep).sqrMagnitude>4){
            ResetStride();
            strideOwner=me;lastStep=Position;lastShot=me.serial;
        }
        Vector3 delta=Position-lastStep;
        lastStep=Position;
        if(IsRemoteClient){
            replicaVelocity=Vector3.Lerp(replicaVelocity,delta/dt,1-Mathf.Exp(-dt*12));
            delta=replicaVelocity*dt;
        }
        lowered=me.Duck;
        UpdateGait(dt,delta);
        StrideCamera();
        if(paused){HideArms();return;}
        bool pet=me.weapon==Item.Critter&&me.critterKind>=0;
        bool shot=pet&&lastShot!=me.serial;
        lastShot=me.serial;
        if(!pet||me.critterReload>0){raiseHand=0;fireAge=10;}
        if(shot&&me.critterReload<=0){
            drawDelay=.128f*(1-Mathf.Max(raiseHand,me.adsBlend));
            fireAge=0;
        }
        fireAge+=dt;
        float delay=drawDelay+(me.critterKind==3?.094f:.075f);
        float release=Mathf.Max(0,fireAge-delay);
        squeeze=Mathf.SmoothStep(0,1,(fireAge-drawDelay)/(delay-drawDelay))*(1-Mathf.SmoothStep(0,1,release/.14f));
        follow=Mathf.Sin(Mathf.Clamp01(release/.205f)*Mathf.PI);
        follow*=follow;
        recoil=(1-Mathf.Exp(-release*95))*Mathf.Exp(-release*17)*(me.critterKind==3?1.4f:1);
        raiseHand=Mathf.MoveTowards(raiseHand,fireAge<.59f?1:0,dt*(fireAge<.59f?5.7f:3.25f));
        if(me.critterReload>0&&pet){
            HideArms();
            if(critHandL)critHandL.gameObject.SetActive(true);
            if(critHandR)critHandR.gameObject.SetActive(true);
            return;
        }
        int slot=pet?me.critterKind:me.weapon==Item.Chalk&&me.ammo>0?4:
            me.weapon==Item.Pen?5:me.weapon==Item.Book?6:7;
        CarryOne(slot);
    }
    void UpdateGait(float dt,Vector3 shift){
        bool flying=me.jumpY>0;
        float metres=shift.magnitude;
        float speed=Mathf.Min(5.6f,metres/dt);
        float fast=Mathf.InverseLerp(3.2f,5.6f,speed);
        if(!flying)phase=Mathf.Repeat(phase+metres*Mathf.PI/Mathf.Lerp(Mathf.Lerp(1.57f,1.90f,fast),1.06f,lowered),2*Mathf.PI);
        float target=flying?0:Mathf.Clamp01(speed/3.2f);
        walk=Mathf.Lerp(walk,target,1-Mathf.Exp(-dt*(target>walk?11:18)));
        run=Mathf.Lerp(run,fast,1-Mathf.Exp(-dt*9));
        land=air&&!flying?1f:land*Mathf.Exp(-dt*12);
        air=flying;
        // Filter inertia in world space. Rotating the view alone produces no acceleration.
        Vector3 v=shift/dt;
        Vector3 lag=Quaternion.Euler(0,-me.yaw,0)*(smoothed-v)/5.6f;
        smoothed=Vector3.Lerp(smoothed,v,1-Mathf.Exp(-dt*14));
        slide=Mathf.Lerp(slide,Mathf.Clamp(lag.x,-1,1),1-Mathf.Exp(-dt*20));
        push=Mathf.Lerp(push,Mathf.Clamp(lag.z,-1,1),1-Mathf.Exp(-dt*20));
    }
    void StrideCamera(){
        float ads=me.adsBlend;
        float scale=(1-.95f*ads)*(1-.46f*lowered);
        float side=Mathf.Sin(phase)*walk;
        float step=Mathf.Cos(2*phase+.35f)*walk;
        float bounce=step*(.015f+.015f*run)-.039f*land-.01f*Mathf.Abs(push);
        float horizontal=side*(.009f+.009f*run)+.032f*slide;
        var offset=Quaternion.Euler(0,me.yaw,0)*new Vector3(horizontal,bounce,push*.065f)*scale;
        float roll=scale*(side*(.15f+.30f*run)+.48f*slide);

        var tr=Map.View.transform;
        tr.SetPositionAndRotation(Position+Vector3.up*(1.68f-.54f*lowered+me.jumpY)+offset,Quaternion.Euler(me.pitch,me.yaw,roll));
        Map.View.fieldOfView=Mathf.Lerp(72f+run*4f,50f,ads);
    }
    // Camera space two-link arm, solved from the grip back to an outward elbow.
    void Reach(Transform hand,int side,Vector3 wrist,float lead){
        Vector3 shoulder=shoulderR;
        Vector3 path=wrist-shoulder;
        Vector3 axis=path.normalized;
        const float upper=.322f,lower=.31f;
        float d=Mathf.Max(.01f,path.magnitude);
        float along=(d*d+upper*upper-lower*lower)/(2*d);
        Vector3 bend=Vector3.ProjectOnPlane(new Vector3(side*(.32f+.09f*lead),-1,.04f),axis).normalized;
        Vector3 elbow=shoulder+axis*along+bend*Mathf.Sqrt(Mathf.Max(0,upper*upper-along*along));
        hand.localPosition=wrist;
        hand.localRotation=Quaternion.FromToRotation(Vector3.up,wrist-elbow);
    }
    // Solve in torso space. Camera pitch changes what is visible, not the gait.
    Quaternion torsoToView;
    Vector3 shoulderR;
    static void SwingAngles(int side,float stride,int load,float phase,float run,
                            out float upper,out float fore,out float inward){
        float lead=side*Mathf.Sin(phase-.08f);
        float followHand=side*Mathf.Sin(phase-.37f);
        float fast=run*stride;
        float arc=load==7?39f:load==4?36f:load==2||load==5?25f:29f;
        float flex=load==7?41f:load==4?30f:25f;
        float crest=fast*Mathf.Max(0,followHand);
        upper=(4f-10f*fast+lead*stride*Mathf.Lerp(19,arc,run))*Mathf.Deg2Rad;
        fore=(-57f+crest*(load==7?8f:6f)+15f*stride+30f*fast+followHand*stride*Mathf.Lerp(16,flex,run))*Mathf.Deg2Rad;
        inward=.065f+fast*(.05f+.109f*followHand);
    }
    void Relaxed(Transform arm,int side,float stride,int load){
        SwingAngles(side,stride,load,phase,run,out float upper,out float fore,out float inward);
        Vector3 shoulder=new Vector3(.207f*side,-.20f,-.07f);
        Vector3 elbow=shoulder+new Vector3(.044f*side,-.319f*Mathf.Cos(upper),.319f*Mathf.Sin(upper));
        Vector3 forearm=new Vector3(-side*inward,Mathf.Sin(fore),Mathf.Cos(fore)).normalized;
        arm.localPosition=torsoToView*(elbow+.31f*forearm);
        arm.localRotation=torsoToView*Quaternion.FromToRotation(Vector3.up,forearm);
    }
    MaterialPropertyBlock propLight;
    void FillLight(Renderer mesh,float gain){
        var mat=mesh.sharedMaterial;
        if(!mat||!mat.HasProperty("_EmissionColor"))return;
        if(propLight==null)propLight=new MaterialPropertyBlock();
        propLight.Clear();
        propLight.SetVector("_EmissionColor",mat.color*gain);
        mesh.SetPropertyBlock(propLight);
    }
    void CarryOne(int slot){
        if(!freeLeft){
            freeLeft=new GameObject("Left swing").transform;
            freeRight=new GameObject("Right swing").transform;
            foreach(var arm in new[]{freeLeft,freeRight}){
                arm.SetParent(Map.View.transform,false);
                CharacterRig.PenArm(Map,arm,.31f);
                arm.localScale=new Vector3(.81f,1,.81f);
            }
        }
        bool pet=slot<4,empty=slot==7;
        float ads=Mathf.SmoothStep(0,1,me.adsBlend);
        float strength=walk*(1-.54f*lowered)*(1-ads);
        float gait=strength*(.37f+.63f*run);
        float swing=Mathf.Sin(phase-.43f)*gait;
        float beat=Mathf.Sin(phase-.08f)*gait;
        float lift=run*strength;

        freeLeft.gameObject.SetActive(true);freeRight.gameObject.SetActive(true);
        torsoToView=Quaternion.Euler(-Mathf.Clamp(me.pitch,-45,68),0,0);
        shoulderR=torsoToView*new Vector3(.207f,-.2f,-.07f);
        Relaxed(freeLeft,-1,strength*(1-.55f*raiseHand),7);
        Relaxed(freeRight,1,strength,slot);
        if(!held)return;
        var root=held.transform;
        if(prevHeld!=held){
            prevHeld=held;
            propHand=root.Find("Hand");
            if(!pet)foreach(var r in root.GetComponentsInChildren<Renderer>())FillLight(r,slot==4?.155f:.111f);
        }
        // Presentation owns the throw, strike and reload poses.
        if(!pet&&me.attackAnim>0&&propHand){
            propHand.gameObject.SetActive(true);
            freeRight.gameObject.SetActive(false);
            return;
        }
        if(empty)return;
        if(propHand)propHand.gameObject.SetActive(false);
        if(critHandL)critHandL.gameObject.SetActive(false);
        if(critHandR)critHandR.gameObject.SetActive(false);
        var down=Vector3.down*(.014f*land);
        Vector3 wrist=freeRight.localPosition;
        float aimUp=Mathf.Max(ads,Mathf.SmoothStep(0,1,raiseHand));
        if(pet){
            // Bend the elbow on the way up instead of sliding the grip straight to the eye.
            wrist.z+=.105f*4f*aimUp*(1-aimUp);
        }
        if(pet){
            bool dog=slot==2,mouse=slot==3;
            float raise=aimUp;
            wrist=Vector3.Lerp(wrist,new Vector3(.185f,-.18f,.471f),raise);
            wrist=Vector3.Lerp(wrist,new Vector3(.024f,-.181f,.426f),ads);
            wrist+=down+new Vector3(-.004f*squeeze,.006f*squeeze+.008f*recoil,-.026f*recoil);
            float tilt=(1-raise)*(29-14*lift-11*swing);
            var rotation=Quaternion.Slerp(torsoToView,Quaternion.identity,raise)*Quaternion.Euler(tilt-6*recoil+2*squeeze,(1-ads)*(-12-5*swing),-6*(1-ads)-5*swing*(1-raise));
            float size=dog?.72f:mouse?.71f:.735f;
            Vector3 grip=new Vector3((dog?.038f:.042f)*(1-.25f*squeeze),dog?.108f:.106f,dog?-.021f:-.041f);
            root.SetLocalPositionAndRotation(wrist-rotation*(size*grip),rotation);
            critBody.localScale=new Vector3(1-.06f*squeeze,1-.045f*squeeze,1+.04f*squeeze)*size;
            Students.SetNaiwaPose(critRenderer,6f,follow,squeeze);

        }else if(slot==6){
            // Clamp the book against the ribs, with its spine running front to back.
            float tuck=Mathf.SmoothStep(0,1,run*walk);
            var spine=Quaternion.LookRotation(new Vector3(-1,0,.19f),new Vector3(0,.13f,1));
            var rotation=torsoToView*Quaternion.Slerp(Quaternion.Euler(12,-72,-9),spine,tuck);
            var position=torsoToView*Vector3.Lerp(new Vector3(.221f,-.544f,.138f),new Vector3(.225f,-.419f,.087f),tuck);
            position+=down+new Vector3(-.006f,.008f,.006f)*beat;
            root.SetLocalPositionAndRotation(position,rotation);
            wrist=position+rotation*Vector3.Lerp(new Vector3(.063f,-.09f,-.033f),new Vector3(-.035f,.121f,-.047f),tuck);
        }else{
            // Both tools pivot about the grip, not their mesh centre.
            wrist+=down+new Vector3(.012f,-.013f,-.012f);
            var rotation=torsoToView*Quaternion.Euler(42+9*lift-13*swing,-12-8*swing,25+11*beat);
            var contact=new Vector3(.006f,slot==4?-.025f:-.059f,-.006f);
            root.SetLocalPositionAndRotation(wrist-rotation*contact,rotation);
        }
        if(slot==6||aimUp>.001f)Reach(freeRight,1,wrist,beat);
        else freeRight.localPosition=wrist;
    }

 }
}
