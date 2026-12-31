/*
* Copyright (c) 2006-2009 Erin Catto http://www.gphysics.com
*
* This software is provided 'as-is', without any express or implied
* warranty.  In no event will the authors be held liable for any damages
* arising from the use of this software.
* Permission is granted to anyone to use this software for any purpose,
* including commercial applications, and to alter it and redistribute it
* freely, subject to the following restrictions:
* 1. The origin of this software must not be misrepresented; you must not
* claim that you wrote the original software. If you use this software
* in a product, an acknowledgment in the product documentation would be
* appreciated but is not required.
* 2. Altered source versions must be plainly marked as such, and must not be
* misrepresented as being the original software.
* 3. This notice may not be removed or altered from any source distribution.
*/

#ifndef LINE_JOINT_H
#define LINE_JOINT_H

#include <iostream>
using namespace std;

// A line joint with a limit and friction.
class LineJoint : public Test
{
    b2Body* ground;
	b2Body* bikeBody;

    b2LineJoint *j1;
    b2LineJoint *j2;
public:
	LineJoint()
	{
		{
			b2LoopShape shape;

            b2Vec2 vertices[4096];
            vertices[0] = b2Vec2(-40.0f, 0.0f);
            vertices[1] = b2Vec2(5.0f, 0.0f);
            vertices[2] = b2Vec2(5.25f, 0.25f);
            vertices[3] = b2Vec2(5.5f, 0.0f);
            vertices[4] = b2Vec2(20.0f, 0.0f);
            vertices[5] = b2Vec2(100.0f, -100.0f);
            vertices[6] = b2Vec2(-40.0f, -100.0f);
            shape.Create(vertices,7);

			b2BodyDef bd;
			ground = m_world->CreateBody(&bd);
			ground->CreateFixture(&shape, 0.0f);
		}

        {
            b2PolygonShape shape;
            shape.SetAsBox(3,1);
			b2BodyDef bd;
			bd.type = b2_dynamicBody;
			bd.position.Set(0.0f, 7.0f);
            bikeBody = m_world->CreateBody(&bd);
            bikeBody->CreateFixture(&shape,1.0f);
        }

		{
            b2CircleShape shape;
            shape.m_radius = 1.0f;

			b2BodyDef bd;
			bd.type = b2_dynamicBody;
			bd.position.Set(2.0f, 5);
			b2Body* body = m_world->CreateBody(&bd);
			body->CreateFixture(&shape, 1.0f);

			b2LineJointDef jd;
			b2Vec2 axis(0.0f, -1.0f);
			axis.Normalize();
			jd.Initialize(bikeBody, body, b2Vec2(2.0f, 5), axis);
			jd.motorSpeed = 100.0f;
			jd.maxMotorForce = 1000.0f;
			jd.enableMotor = true;
			jd.lowerTranslation = 0.0f;
			jd.upperTranslation = 2.0f;
			jd.enableLimit = false;
            jd.collideConnected=false;
			j1 = (b2LineJoint*)m_world->CreateJoint(&jd);
		}

		{
            b2CircleShape shape;
            shape.m_radius = 1.0f;

			b2BodyDef bd;
			bd.type = b2_dynamicBody;
			bd.position.Set(-2.0f, 5);
			b2Body* body = m_world->CreateBody(&bd);
			body->CreateFixture(&shape, 1.0f);

			b2LineJointDef jd;
			b2Vec2 axis(0.0f, -1.0f);
			axis.Normalize();
			jd.Initialize(bikeBody, body, b2Vec2(-2.0f, 5), axis);
			jd.motorSpeed = 100.0f;
			jd.maxMotorForce = 1000.0f;
			jd.enableMotor = true;
			jd.lowerTranslation = 0.0f;
			jd.upperTranslation = 2.0f;
			jd.enableLimit = false;
            jd.collideConnected=false;
			j2 = (b2LineJoint*)m_world->CreateJoint(&jd);
		}
    }

	void Step(Settings* settings)
	{
		Test::Step(settings);

        b2LineJoint *joint;

        joint = j1;
        if(true || joint->GetJointTranslation()<0.8)
        {
            //joint->SetMaxMotorForce(fabsf((joint->GetJointTranslation() * 100) + (joint->GetJointSpeed() * 10))); // 100 is the spring constant, 10 is the damping constant.
            joint->SetMaxMotorForce(fabsf(2000.0 * (1-joint->GetJointTranslation()) / (joint->GetUpperLimit()-joint->GetLowerLimit())));
            //joint->SetMotorSpeed(joint->GetJointTranslation() > 0 ? 10000 : -10000); // Arbitrary humongous number. 
            joint->SetMotorSpeed( 2 * (1-joint->GetJointTranslation()) );
        }
        else
        {
            joint->SetMaxMotorForce(0);
            joint->SetMotorSpeed(0);
        }

        cout << joint->GetJointTranslation() << '\t' << joint->GetMaxMotorForce() << '\t' << joint->GetMotorSpeed() << endl;

        joint = j2;
        if(true || joint->GetJointTranslation()<0.8)
        {
            //joint->SetMaxMotorForce(fabsf((joint->GetJointTranslation() * 100) + (joint->GetJointSpeed() * 10))); // 100 is the spring constant, 10 is the damping constant.
            joint->SetMaxMotorForce(fabsf(2000.0 * (1-joint->GetJointTranslation()) / (joint->GetUpperLimit()-joint->GetLowerLimit())));
            //joint->SetMotorSpeed(joint->GetJointTranslation() > 0 ? 10000 : -10000); // Arbitrary humongous number. 
            joint->SetMotorSpeed( 2 * (1-joint->GetJointTranslation()) );
        }
        else
        {
            joint->SetMaxMotorForce(0);
            joint->SetMotorSpeed(0);
        }

        cout << joint->GetJointTranslation() << '\t' << joint->GetMaxMotorForce() << '\t' << joint->GetMotorSpeed() << endl;
    }

	static Test* Create()
	{
		return new LineJoint;
	}
};

#endif
