#pragma once

#include <list>

#include "JHZ_Render.h"
#include "TriBufferSwap.h"

enum WorldEventType
{
    WORLD_EVENT_TYPE_NONE,
    INCREASE_GEAR,
    DECREASE_GEAR,
    ENABLE_BOOST,
    JETS_COUNTER_CLOCKWISE,
    JETS_CLOCKWISE,
    BEGIN_STUNT,
    CHANGE_LANE_DOWN,
    CHANGE_LANE_UP,
    BAIL,
    TICK_FINISHED,

    WORLD_EVENT_TYPE_END
};

struct WorldEvent
{
public:
    int tick;
    WorldEventType type;
    int bikeIndex;

    WorldEvent()
        :
        tick(0),
        type(WORLD_EVENT_TYPE_NONE),
        bikeIndex(0)
    {
    }

    WorldEvent(int _tick,WorldEventType _type,int _bikeIndex)
        :
        tick(_tick),
        type(_type),
        bikeIndex(_bikeIndex)
    {
    }
};

struct WorldEventSequence
{
public:
    WorldEvent events[128];
    int eventCount;

    WorldEventSequence()
        :
    eventCount(0)
    {
    }

    void clear()
    {
        eventCount=0;
    }

    WorldEvent &get(int i)
    {
        if(i>=eventCount || i<0)
        {
            throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
        }
        return events[i];
    }

    WorldEvent &operator[](int i)
    {
        if(i>=eventCount || i<0)
        {
            throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
        }
        return events[i];
    }

    int size()
    {
        return eventCount;
    }

    void push_back(const WorldEvent &newEvent)
    {
        events[eventCount++] = newEvent;

        if(eventCount>=128)
        {
            throw CREATE_LOCATEDEXCEPTION_INFO("OOPS");
        }
    }
};

class CL_Surface;
class CL_InputEvent;
class GameObject;
class TankVehicle;

class RadialMenu;

// This is called when a joint in the world is implicitly destroyed
// because an attached body is destroyed. This gives us a chance to
// nullify the mouse joint.
class DestructionListener : public b2DestructionListener
{
public:
	void SayGoodbye(b2Fixture* fixture) { B2_NOT_USED(fixture); }
	void SayGoodbye(b2Joint* joint);

};

const int32 k_maxContactPoints = 2048;

struct ContactPoint
{
	b2Fixture* fixtureA;
	b2Fixture* fixtureB;
	b2Vec2 normal;
	b2Vec2 position;
	b2PointState state;
};

enum DesignType
{
    SMALL_BUMP,
    MID_BUMP,
    LARGE_BUMP,
    SHALLOW_BUMP,
    STEEP_BUMP,
    JUMP,
    ANTI_JUMP,
    SUPER_JUMP,
    DESIGN_TYPE_END
};

class StaticObstacle
{
public:
    vector< shared_ptr<sf::Sprite> > sprites;
    JGTL::Vector2<int> positionXZ;
    b2Body* rigidBody;
    shared_ptr<ObstacleDefinition> definition;

    StaticObstacle()
    {
    }

    StaticObstacle(
        vector< shared_ptr<sf::Sprite> > _sprites,
        JGTL::Vector2<int> _positionXZ,
        shared_ptr<ObstacleDefinition> _definition
        )
        :
        sprites(_sprites),
        positionXZ(_positionXZ),
        rigidBody(NULL),
        definition(_definition)
    {
    }
};

#define STATE_FRAME_SIZE (1024*512)

class WorldInput
{
public:
    GameMode gameMode;
    int playerBikeIndex;

    int numHumanPlayers;
    int humanPlayers[MAX_PLAYERS];

    int playerCount;
    char playerNames[MAX_PLAYERS][MAX_PLAYER_NAME_LENGTH];

    int latency;
    int numLaps;
    string currentTrack;

    string landscape;

    WorldInput()
    {
    }
};

class WorldOutput
{
public:
    int finishTimes[MAX_PLAYERS];

    WorldOutput()
    {
    }
};

struct Landscape
{
    sf::Image image;
    int ymin,ymax,xsize;
    float speedup;
};

class World : public b2ContactListener
{
public:
    typedef boost::array<unsigned char,STATE_FRAME_SIZE> StateBuffer;

    //Input is passed by reference so it can be modified in case of replay mode.
	World(WorldInput &input);
	~World();
	
    void clearTrack();
    void loadDefaultTrack();
	void initialize(WorldInput input);
	void initLevel(WorldInput input);
	
	void addObject(shared_ptr<GameObject> object);
	void addTank(shared_ptr<TankVehicle> tank);

	void run();

    b2World* getBox2DWorld()
    {
        return m_world;
    }

    shared_ptr<TankVehicle> getTank(int i)
    {
        return tanks[i];
    }

    void inputStart(InputType type);
    void inputStop(InputType type);

    void onMouseDown(const sf::Event &event);
    void onMouseUp(const sf::Event &mouseEvent);
    void onMouseMove(const sf::Event &mouseEvent);

	void draw(int timeElapsed_ms);

    void addEvent(WorldEventType type)
    {
        addEvent(type,playerBikeIndex);
    }
    void addEvent(WorldEventType type,int bikeIndex);
	bool update(int timeElapsed);
    void saveOrLoadState(unsigned char* &buffer,int &size,bool save);
    void saveState(unsigned char* &buffer,int &size)
    {
        saveOrLoadState(buffer,size,true);
    }
    void loadState(unsigned char* &buffer,int &size)
    {
        saveOrLoadState(buffer,size,false);
    }
	virtual void PostSolve(b2Contact* contact, const b2ContactImpulse* impulse);

    /// Called when two fixtures begin to touch.
	virtual void BeginContact(b2Contact* contact);

	/// Called when two fixtures cease to touch.
	virtual void EndContact(b2Contact* contact);

	int calcTimeElapsed();

    void generateTerrain();

    int getTrackHeight(int x);

    float getTrackAngle(int x);

    void addDesign(JGTL::Vector2<int> loc,DesignType designType,int arg);
    bool checkNewObstacle(JGTL::Vector2<int> loc,const string &obstacleName);
    void addObstacle(JGTL::Vector2<int> loc,const string &obstacleName);
    void deleteObstacle(shared_ptr<StaticObstacle> obs);

    void addDirtJump(
        const JGTL::Vector2<int> &loc,
        float width,
        float height
        );
    void addAntiDirtJump(
        const JGTL::Vector2<int> &loc,
        float width,
        float height
        );
    void addDirtBump(
        const JGTL::Vector2<int> &loc,
        float width,
        float height
        );

    void addTrackHeight(const JGTL::Vector2<int> &loc);

    const sf::Image* getImageFromName(const string &name);

    void addSprite(shared_ptr<sf::Sprite> sprite,int z)
    {
        depthSpriteMap.insert(pair<int,shared_ptr<sf::Sprite> >(z,sprite));
        spriteDepthMap.insert(pair<sf::Sprite*,int>(sprite.get(),z));
    }

    void removeSprite(shared_ptr<sf::Sprite> sprite)
    {
        map<sf::Sprite*,int>::iterator it = spriteDepthMap.find(sprite.get());
        if(it == spriteDepthMap.end())
        {
            cout << "WARNING: TRIED TO REMOVE A SPRITE THAT WAS NOT THERE\n";
            return;
        }

        int depth = it->second;

        pair<
            multimap<int,shared_ptr<sf::Sprite> >::iterator,
            multimap<int,shared_ptr<sf::Sprite> >::iterator
        > atLevel = depthSpriteMap.equal_range(depth);

        for(
            multimap<int,shared_ptr<sf::Sprite> >::iterator it = atLevel.first;
            it != atLevel.second;
            it++
            )
        {
            if(it->second==sprite)
            {
                depthSpriteMap.erase(it);
                return;
            }
        }
    }

    void updateSprite(shared_ptr<sf::Sprite> sprite,int z)
    {
        map<sf::Sprite*,int>::iterator it = spriteDepthMap.find(sprite.get());
        if(it == spriteDepthMap.end())
        {
            cout << "WARNING: TRIED TO REMOVE A SPRITE THAT WAS NOT THERE\n";
            return;
        }

        int depth = it->second;

        if(depth==z)
        {
            //nothing to do
            return;
        }

        it->second = z;

        pair<
            multimap<int,shared_ptr<sf::Sprite> >::iterator,
            multimap<int,shared_ptr<sf::Sprite> >::iterator
        > atLevel = depthSpriteMap.equal_range(depth);

        for(
            multimap<int,shared_ptr<sf::Sprite> >::iterator it = atLevel.first;
            it != atLevel.second;
            it++
            )
        {
            if(it->second==sprite)
            {
                depthSpriteMap.erase(it);
                depthSpriteMap.insert(pair<int,shared_ptr<sf::Sprite> >(z,sprite));
                return;
            }
        }

        cout << "ERROR! COULD NOT FIND SPRITE!\n";
    }

    void saveTrack(const string &filename);

    void loadTrack(const string &filename);

    bool hasOtherBike(JGTL::Vector3<int> position,int IDToSkip,bool skipY);

    shared_ptr<StaticObstacle> getObstacleAtLocation(JGTL::Range<int> bikeXRange,int lane);

    void postSprite(shared_ptr<sf::Sprite> sprite);

	bool dragging;
    sf::Mouse::Button mouseButtonDown;
	float highlightValue;
		
	std::vector<shared_ptr<GameObject> > objects;
	std::vector<shared_ptr<TankVehicle> > tanks,tankPositions;

	friend class DestructionListener;
	friend class BoundaryListener;
	friend class ContactListener;

    vector<	b2Body* > trackBodies;
	b2AABB m_worldAABB;
	ContactPoint m_points[k_maxContactPoints];
	int32 m_pointCount;
	DestructionListener m_destructionListener;
	DebugDraw* m_debugDraw;
	int32 m_textLine;
	b2World* m_world;
	int32 m_stepCount;

    int editSegment;

    vector<b2Vec2> segmentPositions;
    vector<float> segmentAngles;

    int tick;

    JGTL::InterpolatedValue< JGTL::Vector2<float> > cameraPosition;
    JGTL::InterpolatedValue< JGTL::Vector2<float> > cameraPositionBG;
    float cameraPositionPrevBGX;
    JGTL::Vector2<int> mousePressedScreen;
    JGTL::Vector2<int> mousePressedAbsolute;

    JGTL::Vector2<int> mouseReleasedAbsolute;

    vector< JGTL::Vector2<int> > trackHeights;
    b2Body *grassBody;

    sf::Image oilSlickTex;
    sf::Image dirtTrackTex;
    sf::Image bottomTrackTex;
    sf::Image spedometerTex;
    sf::Image boostLevelImage;
    sf::Image boostingLevelImage;
    sf::Image speedLevelImage;

    JGTL::Vector2<int> spedometerPosition;

    vector<sf::Image> landscapeTextures;

    sf::Image awesomeJumpImage;
    shared_ptr<sf::Sprite> awesomeJump;

    sf::Image goodJumpImage;
    shared_ptr<sf::Sprite> goodJump;

    sf::Image badJumpImage;
    shared_ptr<sf::Sprite> badJump;

    sf::Image injuryImage;
    shared_ptr<sf::Sprite> injury;

    vector< shared_ptr<StaticObstacle> > obstacles;

    bool trackDirty;

    map<string,sf::Image> nameImageMap;

    multimap<int,shared_ptr<sf::Sprite> > depthSpriteMap;
    map<sf::Sprite*,int> spriteDepthMap;

    multimap<int,shared_ptr<sf::Sprite> > depthSpriteMapGUI;

    map<shared_ptr<sf::Sprite>,int> spriteDisplayTimeGUI;

    sf::Font font;

    GameMode gameMode;
    int playerBikeIndex,viewBikeIndex;
    vector<int> humanPlayers;
    int playerCount;
    int latency;
    int numLaps;

    TriBufferSwap<StateBuffer> stateBuffers;
    TriBufferSwap<WorldEventSequence> eventBuffers;
    unsigned char gotTick[MAX_PLAYERS];

    vector<Landscape> landscapesBG;
    vector<Landscape> landscapesFG;

    gzFile replayBufferFile;
    gzFile eventBufferFile;

    int zoomedWidth;
    int zoomedHeight;
    JGTL::InterpolatedValue<float> zoom;

    string obstacleBrush;
    bool displayPhysics;

    int timeSincePlayerFinish;

    WorldOutput output;

};
