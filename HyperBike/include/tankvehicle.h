#pragma once

#include "gameobject.h"

class CL_Sprite;
class CL_SoundBuffer;

class b2Body;
class b2Joint;

enum SegmentType
{
    SEGMENT_HEAD,
    SEGMENT_CHEST,
    SEGMENT_UPPER_LEG_LEFT,
    SEGMENT_UPPER_LEG_RIGHT,
    SEGMENT_LOWER_LEG_LEFT,
    SEGMENT_LOWER_LEG_RIGHT,
    SEGMENT_FOOT_LEFT,
    SEGMENT_FOOT_RIGHT,
    SEGMENT_UPPER_ARM_LEFT,
    SEGMENT_UPPER_ARM_RIGHT,
    SEGMENT_LOWER_ARM_LEFT,
    SEGMENT_LOWER_ARM_RIGHT,

    SEGMENT_BODY,
    SEGMENT_FRONT_WHEEL,
    SEGMENT_BACK_WHEEL,

    SEGMENT_END
};

extern const char *SegmentNames[];

class BodySegment
{
public:
    SegmentType type;
	shared_ptr<sf::Sprite> sprite;
	shared_ptr<sf::Sprite> colorSprite;
	shared_ptr<sf::Sprite> shadowSprite;
    b2Body* rigidBody;
    SegmentType parentType;
    b2Joint *joint;
    JGTL::Vector2<float> position;
    JGTL::Vector2<float> defaultPosition;
    float angle,defaultAngle;

    BodySegment()
    {
    }

    BodySegment(
        SegmentType _type,
	    shared_ptr<sf::Sprite> _sprite,
	    shared_ptr<sf::Sprite> _colorSprite,
	    shared_ptr<sf::Sprite> _shadowSprite,
        b2Body* _rigidBody,
        SegmentType _parentType,
        b2Joint *_joint,
        JGTL::Vector2<float> _position,
        float _angle
        );

    ~BodySegment();
};

//NOTE: IF THE DRIVER IS RAGOLL, ASSUME THE BIKE IS TOO
#define RAGDOLL_DRIVER (0x1)
#define RAGDOLL_BIKE   (0x2)
#define RAGDOLL_BIKE_AND_DRIVER   (0x3)

class TankVehicle : public GameObject
{
public:
	enum TankType
	{
		SPACE_SHOOT
	};
	
// Construction
public:
	TankVehicle(TankType type, int _ID, bool _useAI, string _name);

    virtual ~TankVehicle();

	void setAngle(float newAngle);

    inline JGTL::Vector3<int> getPosition()
    {
        return position;
    }

	void setPosition(JGTL::Vector3<int> newPos);

    void setZPosition(int newZ);
	
	virtual void updateSprites();
	virtual bool update(int timeElapsed_ms);

    void setRagdollMode(int _ragdollMode);
    inline int getRagdollMode()
    {
        return ragdollMode;
    }

    int getNumSegments()
    {
        return SEGMENT_END;
    }

    BodySegment *getSegment(int i)
    {
        return &segments[i];
    }

    inline BodySegment *getSegment(SegmentType type)
    {
        return &segments[(int)type];
    }

    b2Body* getCharacterBody()
    {
        return characterBody;
    }

    void setMotorSpeed(float newSpeed,bool enable);

    void enableBoost()
    {
        if(boostMeter>=BOOST_METER_NEEDED)
        {
            inBoost = true;
        }
    }

    inline float getScale()
    {
        return scale;
    }

    void beginStunt()
    {
        if(stuntAnimationFrame==-1)
        {
            stuntAnimationFrame=0;
        }
    }

    bool inStunt()
    {
        return stuntAnimationFrame!=-1;
    }

    void wipeout();

    bool isBackTireOnGround()
    {
        return backTireOnGround>0;
    }

    bool isFrontTireOnGround()
    {
        return frontTireOnGround>0;
    }

    void applyGas();

    void applyBrakeReverse();

    void releaseGas();

    void spinBodyLeft();
    void spinBodyRight();

    void saveOrLoadState(unsigned char* &buffer,int &size,bool save);

    void enableExtraMedia();

    void disableExtraMedia();

    void drawParticles();

    signed char laneDelta;
    signed char lap;

    signed char userGasOrBreak;
    signed char userJets;
    signed char userLaneDelta;

    // Implementation:
public:
    string name;
    JGTL::Vector3<int> position;
	
    unsigned char ragdollMode;

    BodySegment segments[SEGMENT_END];

    pair<int,int> bikeSegments;
    pair<int,int> driverSegments;

    vector<int> drawOrder;

    b2Body* characterBody;

    float scale;
    int ID;

    unsigned short boostMeter;
    unsigned char inBoost;

    map<SegmentType,pair<JGTL::Vector2<float>,float> > basePose;
    vector< map<SegmentType,pair<JGTL::Vector2<float>,float> > > stuntAnimation;
    int stuntAnimationFrame;

    signed char backTireOnGround;
    signed char frontTireOnGround;

    int timeInDriverRagdoll;
    int hangTime;
    float angleOnTakeoff;
    unsigned char lastFrameInAir;
    float landAngleOffset;

    signed char useAI;
    signed char commitToBackflip;
    short timeSinceMoved;

    int speed;

    sf::Text nameSFML;

    SPK::SFML::SFMLSystem* dirtSystem;
    SPK::SFML::SFMLSystem* engineSystem;
    bool ignoreParticles;

    int racePosition;
    JGTL::InterpolatedValue<float> angleSpeedFiltered;

    unsigned short specialCounts[SPECIAL_END];

    int finishTime;
};

