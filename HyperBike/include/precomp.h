#pragma once

#include <cmath>
#include <vector>
#include <fstream>
#include <iostream>
#include <algorithm>
using namespace std;

#include "JGTL_Ray2.h"
#include "JGTL_Vector2.h"
#include "JGTL_Vector3.h"
#include "JGTL_LocatedException.h"
#include "JGTL_InterpolatedValue.h"
#include "JGTL_StringConverter.h"
#include "JGTL_Range.h"
#include "JGTL_Serialization.h"
#include "JGTL_Random.h"
#include "JGTL_Variant.h"

#include <boost/thread/xtime.hpp>
#include <boost/shared_ptr.hpp>
#include <boost/array.hpp>
#include <boost/thread/thread.hpp>
#include <boost/thread/mutex.hpp>
#include <boost/bind.hpp>
#include <boost/shared_ptr.hpp>
#include <boost/enable_shared_from_this.hpp>
#include <boost/asio.hpp>
#include <boost/filesystem.hpp>
#include <boost/algorithm/string.hpp>

//using namespace boost;
//using boost::shared_ptr;
using boost::asio::ip::tcp;
using boost::asio::ip::udp;

//#include "proAudioRt.h"
#include <SFML/Audio.hpp>

#include <Box2D/Box2D.h>

#include <SFML/Graphics.hpp>

#include <SPK.h>
#include <SPK_SFML.h>

#include <cstdio>
#include <cstring>
#include <stdlib.h>
#include <iostream>
#include "GetTime.h"
#include "RakPeerInterface.h"
#include "MessageIdentifiers.h"
#include "RakNetTypes.h"
#include "RakSleep.h"
#include "FullyConnectedMesh2.h"
#include "ConnectionGraph2.h"
#include <assert.h>
#include "SocketLayer.h"
#include "Kbhit.h"
#include "PacketLogger.h"
#include "BitStream.h"
#include "NatPunchthroughClient.h"
#include "NatPunchthroughServer.h"

#include "json/json.h"

#include "zlib.h"

#define WORLD_PHYSICS_RATIO (1.0f/100.0f)
#define PHYSICS_WORLD_RATIO (1.0f / WORLD_PHYSICS_RATIO)
#define RAD_TO_DEG (57.295779513082323f)
#define DEG_TO_RAD (0.017453292519943295f)
#define BIKE_WIDTH (25)

#define MAX_PLAYERS (512)
#define MAX_PLAYER_NAME_LENGTH (256)

#define FAKE_MASTER_SERVER (0)

#define BOOST_METER_NEEDED (10000)

const int MILLISECONDS_PER_SECOND = 1000;
const int NANOSECONDS_PER_SECOND = 1000000000;
const int NANOSECONDS_PER_MILLISECOND = 1000000;

enum GameMode
{
    GAME_MODE_MAIN_MENU,
    GAME_MODE_PRACTICE,
    GAME_MODE_SINGLEPLAYER,
    GAME_MODE_MULTIPLAYER,
    GAME_MODE_REPLAY,
    GAME_MODE_EDITOR,
    GAME_MODE_QUIT,
    GAME_MODE_END
};

inline bool gameIsPlaying(GameMode gameMode)
{
    return 
        gameMode==GAME_MODE_PRACTICE ||
        gameMode==GAME_MODE_SINGLEPLAYER ||
        gameMode==GAME_MODE_MULTIPLAYER;
}

enum InputType
{
    INPUT_ROTOR_RAGDOLL,
    INPUT_REWIND_WORLD,
    INPUT_BEGIN_STUNT,
    INPUT_INCREASE_GEAR,
    INPUT_DECREASE_GEAR,
    INPUT_ENABLE_BOOST,
    INPUT_JETS_COUNTER_CLOCKWISE,
    INPUT_JETS_CLOCKWISE,
    INPUT_CHANGE_LANE_UP,
    INPUT_CHANGE_LANE_DOWN,
    INPUT_CHANGE_VIEW_UP,
    INPUT_CHANGE_VIEW_DOWN,
    INPUT_BAIL,
    INPUT_EDITOR_MOVE_LEFT,
    INPUT_EDITOR_MOVE_RIGHT,
    INPUT_TYPE_END
};

enum SpecialType
{
    SPECIAL_BACKFLIP,
    SPECIAL_FRONTFLIP,
    SPECIAL_STUNT,
    SPECIAL_END
};

struct ObstacleDefinition
{
    string name;
    vector<pair<sf::Image,int> > imageZPairs;
    JGTL::Vector2<int> spriteCenter;
    int zWidth;
    vector<shared_ptr<b2PolygonShape> > shapes;
    JGTL::Range<int> xRange;
};

struct Circuit
{
    string name;
    vector<string> trackNames;
};
extern map<string,shared_ptr<Circuit> > circuitMap;

extern map<string,shared_ptr<ObstacleDefinition> > obstacleDefinitionMap;

extern const string &getRandomName(double d);
extern JGTL::Random *RNG;

class World;

extern sf::RenderWindow *app;
extern World *world;
extern int SCREEN_WIDTH;
extern int SCREEN_HEIGHT;

extern map<string,vector<sf::SoundBuffer> > soundBufferMap;
extern map<string,sf::Sound> soundLoopMap;

extern vector< pair<string,double> > randomNames;
extern JGTL::Random *RNG;

extern map<string,SPK::SFML::SFMLSystem*> particleBaseSystems;
extern SPK::Vector3D particleGravity;

typedef JGTL::Variant<string,double,int> OptionType;
extern map<string,OptionType > options;

extern bool quit;
extern GameMode nextGameMode;

#define COLLISION_CATEGORY_DRIVER_TRUNK_AND_BIKE (0x0002)
#define COLLISION_CATEGORY_DRIVER_LIMBS (0x0004)

////////////////////////////////////////////////////////////
/// Check the last OpenGL error
///
////////////////////////////////////////////////////////////
inline void GLCheckError(const std::string& File, unsigned int Line)
{
    // Get the last error
    GLenum ErrorCode = glGetError();

    if (ErrorCode != GL_NO_ERROR)
    {
        std::string Error = "unknown error";
        std::string Desc  = "no description";

        // Decode the error code
        switch (ErrorCode)
        {
            case GL_INVALID_ENUM :
            {
                Error = "GL_INVALID_ENUM";
                Desc  = "an unacceptable value has been specified for an enumerated argument";
                break;
            }

            case GL_INVALID_VALUE :
            {
                Error = "GL_INVALID_VALUE";
                Desc  = "a numeric argument is out of range";
                break;
            }

            case GL_INVALID_OPERATION :
            {
                Error = "GL_INVALID_OPERATION";
                Desc  = "the specified operation is not allowed in the current state";
                break;
            }

            case GL_STACK_OVERFLOW :
            {
                Error = "GL_STACK_OVERFLOW";
                Desc  = "this command would cause a stack overflow";
                break;
            }

            case GL_STACK_UNDERFLOW :
            {
                Error = "GL_STACK_UNDERFLOW";
                Desc  = "this command would cause a stack underflow";
                break;
            }

            case GL_OUT_OF_MEMORY :
            {
                Error = "GL_OUT_OF_MEMORY";
                Desc  = "there is not enough memory left to execute the command";
                break;
            }

        }

        // Log the error
        std::cout << "An internal OpenGL call failed in "
                  << File.substr(File.find_last_of("\\/") + 1) << " (" << Line << ") : "
                  << Error << ", " << Desc
                  << std::endl;
    }
}

#define GLCheck(Func) ((Func), GLCheckError(__FILE__, __LINE__))

#define ENABLE_ENGINE_SOUND (1)

/**
 * Returns a time that is projected into the future
 */
inline boost::xtime getFutureTime(int secs, int msecs=0, int nsecs=0)
{
	const int MILLISECONDS_PER_SECOND = 1000;
	const int NANOSECONDS_PER_SECOND = 1000000000;
	const int NANOSECONDS_PER_MILLISECOND = 1000000;

	boost::xtime xt;
	if (boost::TIME_UTC_ != boost::xtime_get (&xt, boost::TIME_UTC_))
		throw std::runtime_error("boost::xtime_get != boost::TIME_UTC");

	nsecs += xt.nsec;
	msecs += nsecs / NANOSECONDS_PER_MILLISECOND;
	secs += msecs / MILLISECONDS_PER_SECOND;
	nsecs += (msecs % MILLISECONDS_PER_SECOND) * NANOSECONDS_PER_MILLISECOND;
	xt.nsec = nsecs % NANOSECONDS_PER_SECOND;
	xt.sec += secs + (nsecs / NANOSECONDS_PER_SECOND);

	return xt;
}

/**
 * Returns the difference of the two times in milliseconds
 */
inline boost::xtime::xtime_sec_t subtractMS(boost::xtime &xt1,boost::xtime &xt2)
{
	const int MILLISECONDS_PER_SECOND = 1000;
	const int NANOSECONDS_PER_SECOND = 1000000000;
	const int NANOSECONDS_PER_MILLISECOND = 1000000;

	boost::xtime::xtime_sec_t value=0;

	value += (xt1.sec-xt2.sec)*MILLISECONDS_PER_SECOND;

	value += (xt1.nsec-xt2.nsec)/NANOSECONDS_PER_MILLISECOND;

	return value;
}
